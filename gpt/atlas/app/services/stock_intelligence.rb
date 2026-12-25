# Read-only, deterministic scenario analysis over a single authorized inventory
# projection. Never recommend transfers from a sample of a larger network.
class StockIntelligence
  MAX_SITES = 5_000
  MAX_DETAILS = 50
  VIEWS = %w[shortage surplus inventory highest lowest unmarked uninspected].freeze

  def initialize(input)
    @target = input[:target]
    @view = input[:view]
    @region = input[:region]
    @cross = input[:cross_region]
    @limit = input.fetch(:limit, MAX_DETAILS)
    unless @target.is_a?(Integer) && @target.between?(1, 2_147_483_647) &&
        VIEWS.include?(@view) && [ true, false ].include?(@cross) &&
        (@region.nil? || @region.is_a?(String)) && @limit.is_a?(Integer) && @limit.between?(1, MAX_DETAILS)
      raise WarehouseImport::Invalid, "Choose a valid inventory view, target and transfer policy."
    end
  end

  def call
    scope = Entity.where(kind: "warehouse", group_primary_id: nil)
    scope = scope.where(region: @region) if @region.present?
    rows = scope.select(:id, :kind, :code, :name, :region, :cartons, :revision, :inspection, :location)
      .order(:code, :id).limit(MAX_SITES + 1).to_a
    raise WarehouseImport::Invalid, "More than #{MAX_SITES} sites. Select a smaller region to run the analysis." if rows.size > MAX_SITES
    raise WarehouseImport::Invalid, "A warehouse has no stock count. Check the inventory before planning." if rows.any? { |row| row.cartons.nil? }

    matches = ranked(rows)
    plan, local_count = allocate(rows)
    {
      summary: summarize(rows), regions: rows.group_by(&:region).map { |region, sites| summarize(sites).merge(region: region) }
        .sort_by { |group| [ -group[:gap], group[:region].to_s ] },
      matched: matches.size, matched_stock: matches.sum(&:cartons),
      evidence: matches.first(@limit).map { |row| reference(row).merge(inspection: row.inspection, mapped: row.location.present?) },
      local_count: local_count, local_moved: plan.first(local_count).sum { |move| move[:quantity] },
      moved: plan.sum { |move| move[:quantity] }, transfers: plan.first(MAX_DETAILS), transfer_count: plan.size
    }
  end

  private

  def summarize(rows)
    { count: rows.size, stock: rows.sum(&:cartons), below: rows.count { |r| r.cartons < @target },
      gap: rows.sum { |r| [ @target - r.cartons, 0 ].max },
      spare: rows.sum { |r| [ r.cartons - @target, 0 ].max } }
  end

  def reference(row)
    row.slice(:id, :kind, :code, :name, :cartons, :revision, :region)
  end

  def ranked(rows)
    low = ->(r) { [ r.cartons, r.code, r.id ] }
    high = ->(r) { [ -r.cartons, r.code, r.id ] }
    case @view
    when "shortage" then rows.select { |r| r.cartons < @target }.sort_by(&low)
    when "surplus" then rows.select { |r| r.cartons > @target }.sort_by(&high)
    when "highest" then rows.sort_by(&high).first(@limit)
    when "lowest" then rows.sort_by(&low).first(@limit)
    when "unmarked" then rows.select { |r| r.location.nil? }
    when "uninspected" then rows.select { |r| r.inspection.nil? }
    when "inventory" then rows
    end
  end

  def allocate(rows)
    balances = rows.to_h { |row| [ row.id, row.cartons - @target ] }
    moves = []
    # Use local stock before looking outside a region. Unknown regions do
    # not establish locality. Always work from the remaining balances.
    rows.group_by(&:region).each do |region, group|
      match(group, balances, moves) if region.present?
    end
    local_count = moves.size
    match(rows, balances, moves) if @cross
    [ moves, local_count ]
  end

  def match(rows, balances, moves)
    donors = rows.select { |r| balances[r.id].positive? }.sort_by { |r| [ -balances[r.id], r.code, r.id ] }
    needs = rows.select { |r| balances[r.id].negative? }.sort_by { |r| [ balances[r.id], r.code, r.id ] }
    index = 0
    needs.each do |site|
      while balances[site.id].negative?
        donor = donors[index]
        return unless donor
        quantity = [ balances[donor.id], -balances[site.id] ].min
        balances[donor.id] -= quantity
        balances[site.id] += quantity
        index += 1 if balances[donor.id].zero?
        moves << { from: reference(donor), to: reference(site), quantity: quantity,
          from_after: @target + balances[donor.id], to_after: @target + balances[site.id] }
      end
    end
  end
end
