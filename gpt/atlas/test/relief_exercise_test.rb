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
