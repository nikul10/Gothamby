require_relative "test_helper"

class ReliefExerciseTest < ActiveSupport::TestCase
  def setup
    @member = member("analyst", "Defence")
    @settings = { people: 24, litres: 10, capacity: 100, stock: 50, output: 0, bays: 1,
      delivery: 100, arrival: 5, delay: 2, outage: 0, hours: 24 }
  end

  def exercise
    @member.within do
      @desk = ReliefExercise.new(@member)
      yield
      raise ActiveRecord::Rollback
    end
  end

  test "deliveries occur at elapsed boundaries and never erase earlier missed demand" do
    exercise do
      report = @desk.preview(@settings)[:snapshot]
      baseline, stress = report.values_at(:baseline, :disruption)
      assert_equal [ 90, 90 ], [ baseline[:unmet], stress[:unmet] ]
      assert_equal 0, baseline[:points][4][:stock]
      assert_equal 90, baseline[:points][5][:stock]
      assert_equal 10, stress[:points][5][:missing]
      assert_equal 90, stress[:points][7][:stock]
      assert_equal 9, stress[:shortage_hours]
      assert_equal 0, stress[:overflow]
    end
  end

  test "overflow and fractional demand use exact totals, delayed delivery can fall outside the window" do
    exercise do
      result = @desk.preview(@settings.merge(people: 1, litres: 1, arrival: 1, delay: 23, stock: 100))[:snapshot]
      assert_in_delta 99.96, result[:baseline][:overflow], 0.001
      assert_equal 99, result[:disruption][:points].last[:stock]
      assert_equal 0, result[:disruption][:points].sum { |p| p[:delivered] }
      missing = @desk.preview(@settings.merge(people: 1, litres: 1, delivery: 0, stock: 0))[:snapshot][:baseline]
      assert_equal 1, missing[:unmet]
      assert_equal 24, missing[:shortage_hours]
    end
  end

  test "zero bays, scheduled returns, network outage and frozen revisions" do
    exercise do
      book = AgencyRegister.new(@member)
      unit = book.create(title: "Exercise filter", family: "Water", note: "Check")
      repair = book.change(unit.id, operation: "Schedule service", note: "Repair", hours: 1)
      power = book.create(title: "Generator", family: "Power", note: "Check")
      stopped = @desk.preview(@settings.merge(bays: 0))[:snapshot][:equipment]
      assert_nil stopped.find { |r| r[:id] == repair.id }[:finish]
      assert_not_includes stopped.pluck(:id), power.id
      assert_not_includes stopped.pluck(:id), unit.id
      result = @desk.preview(@settings.merge(output: 20, outage: 4, bays: 6))
      plan = result[:snapshot]
      assert_equal 1, plan[:equipment].find { |r| r[:id] == repair.id }[:finish]
      assert_operator plan[:baseline][:points][1][:ready], :>, plan[:baseline][:points][0][:ready]
      assert_equal 0, plan[:disruption][:points][3][:production]
      assert_equal plan[:baseline][:points][4][:production], plan[:disruption][:points][4][:production]
      saved = @desk.save(reviewed: true, token: result[:token], note: "Check overflow", snapshot: {})
      book.change(repair.id, operation: "Complete service", note: "Checked")
      assert_equal plan.as_json, @desk.read(saved.id).fetch("snapshot")
      assert_not_includes @desk.preview(@settings)[:snapshot][:equipment].pluck(:id), repair.id
      assert_raises(ActiveRecord::RecordNotFound) { @desk.read(power.id) }
    end
  end

  test "stress grid preserves the exercise and compares both safeguards on each timing" do
    exercise do
      settings = @settings.merge(outage: 12, delay: 10, step: 4, buffer: 20, backup: 5, output: 10)
      book = AgencyRegister.new(@member)
      book.create(title: "Ready water unit", family: "Water", note: "Training")
      preview = @desk.preview(settings)
      plan = preview[:snapshot]
      assert_equal @desk.preview(@settings.merge(outage: 12, delay: 10, output: 10))[:snapshot][:disruption], plan[:disruption]
      grid = plan[:stress]
      assert_equal 25, grid.size
      assert_equal 25, grid.uniq { |cell| cell.values_at(:outage, :delay) }.size
      center = grid.find { |cell| cell[:outage] == 12 && cell[:delay] == 10 }
      assert_equal (5...12).to_a, center[:original][:gaps]
      assert_equal 70, center[:original][:unmet]
      assert_equal 0, center[:contingency][:unmet]
      assert_empty center[:contingency][:gaps]
      grid.each do |cell|
        assert_operator cell[:contingency][:unmet], :<=, cell[:original][:unmet]
        assert_operator cell[:contingency][:shortage_hours], :<=, cell[:original][:shortage_hours]
      end
      saved = @desk.save(reviewed: true, token: preview[:token], note: "Compare", stress: [])
      assert_equal plan.as_json, @desk.read(saved.id).fetch("snapshot")
    end
  end

  test "stress testing collapses equivalent boundaries and handles legacy and invalid settings" do
    exercise do
      refute @desk.preview(@settings)[:snapshot].key?(:stress)
      options = @settings.merge(outage: 72, arrival: 21, delay: 72, step: 6, buffer: 0, backup: 0)
      grid = @desk.preview(options)[:snapshot][:stress]
      assert_equal [ 12, 18, 24 ].product([ 0, 3 ]), grid.map { |c| c.values_at(:outage, :delay) }
      assert grid.all? { |c| c[:original] == c[:contingency] }
      dry = @desk.preview(options.merge(delivery: 0))[:snapshot][:stress]
      assert_equal [ 0 ], dry.pluck(:delay).uniq
      assert_equal 3, dry.size
      [ { step: 0 }, { step: 2.5 }, { backup: 73 }, { buffer: 51 }, { buffer: -1 }, { backup: nil } ].each do |edit|
        assert_raises(WarehouseImport::Invalid) { @desk.preview(options.merge(edit)) }
      end
      assert_raises(WarehouseImport::Invalid) { @desk.preview(@settings.merge(step: 6)) }
    end
  end

  test "validates scope, membership, bounds, signoff and expiration" do
    exercise do
      invalid = WarehouseImport::Invalid
      [ { hours: 12 }, { arrival: 0 }, { stock: 101 }, { people: 2.5 }, { delivery: -1 }, { outage: 73 },
        { output: "2" }, { bays: 7 }, { delay: nil } ].each do |edit|
        assert_raises(invalid) { @desk.preview(@settings.merge(edit)) }
      end
      input = { reviewed: true, token: @desk.preview(@settings)[:token], note: "Checked" }
      [ { token: "bad" }, { reviewed: false }, { note: " " } ].each do |edit|
        assert_raises(invalid) { @desk.save(input.merge(edit)) }
      end
      reader = ReliefExercise.new(member("reader", "Defence"))
      assert_nil reader.preview(@settings)[:token]
      assert_raises(Pundit::NotAuthorizedError) { reader.save(input) }
      assert_raises(Pundit::NotAuthorizedError) { ReliefExercise.new(member("analyst", "CID")) }
      assert_raises(invalid) { ReliefExercise.new(member("publisher", "Defence")).save(input) }
      travel 11.minutes do
        assert_raises(invalid) { @desk.save(input) }
      end
    end
  end
end
