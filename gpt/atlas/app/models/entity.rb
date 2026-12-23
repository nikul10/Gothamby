class Entity < ApplicationRecord
  has_many :stock_counts
  after_create :record_baseline, if: -> { kind == "warehouse" }

  def correct!(cartons:, effective_on:, reason:, actor:)
    with_lock do
      next_revision = revision + 1
      stock_counts.create!(tenant_id: tenant_id, workspace_id: workspace_id, revision: next_revision,
        actor_id: actor.id, cartons: cartons, effective_on: effective_on, reason: reason)
      current = stock_counts.at(effective: Date.current, known: Time.current)
      update!(cartons: current.cartons, revision: next_revision)
    end
  end

  private

  def record_baseline
    stock_counts.create!(tenant_id: tenant_id, workspace_id: workspace_id, revision: revision,
      effective_on: Date.current, reason: "Initial count", cartons: cartons)
  end
end
