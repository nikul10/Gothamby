require_relative "test_helper"

class AgencyBriefingsTest < ActiveSupport::TestCase
  def exercise
    @author = member("analyst", "Police")
    @publisher = member("publisher", "Police")
    @reader = member("reader", "Police")
    @author.within do
      @desk = AgencyBriefings.new(@author)
      @slide = { layout: "statement", heading: "Opening", content: "Audience text", notes: "Presenter only" }
      @input = { title: "Morning desk", slides: [ @slide, @slide.merge(heading: "Closing") ] }
      yield
      raise ActiveRecord::Rollback
    end
  end

  test "library separates public versions from drafts and never matches notes" do
    exercise do
      initial = @desk.draft(@input.merge(slides: [ @slide.merge(content: "Audit 40%_done") ]))
      @publisher.within do
        editor = AgencyBriefings.new(@publisher)
        public_row = editor.publish(initial.id, reviewed: true)
        editor.draft(@input.merge(title: "New confidential wording", previous_id: public_row.id))
        assert_equal 0, editor.library(q: "40%_done")[:total]
        assert_equal 2, editor.library(q: "AUDIT 40%_done", group: "history")[:total]
        assert_equal 1, editor.library(q: "confidential wording", group: "drafts")[:total]
        assert_equal 0, editor.library(q: "Presenter only", group: "history")[:total]
        assert_equal 0, editor.library(q: "40%done", group: "published")[:total]
        @reader.within do
          library = AgencyBriefings.new(@reader)
          assert_equal [ public_row.id ], library.library(q: "40%_done")[:items].pluck(:id)
          assert_equal 0, library.library(q: "confidential wording", group: "history")[:total]
          assert_equal 0, library.library(group: "drafts")[:total]
        end
      end
    end
  end

  test "library covers records beyond the old 50 item cutoff" do
    exercise do
      53.times { |i| @desk.draft(@input.merge(title: "Paging exercise #{i}")) }
      page = @desk.library(q: "Paging exercise", page: "99")
      assert_equal [ 53, 5, 5 ], [ page[:total], page[:page], page[:items].length ]
      assert_raises(WarehouseImport::Invalid) { @desk.library(page: "0") }
      assert_raises(WarehouseImport::Invalid) { @desk.library(group: "other") }
    end
  end

  test "revision comments do not move and a stale save cannot replace newer work" do
    exercise do
      v1 = @desk.draft(@input)
      @desk.comment(v1.id, position: 1, note: "Check opening")
      v2 = @desk.draft(@input.merge(previous_id: v1.id, slides: @input[:slides].reverse))
      assert_empty @desk.detail(v2.id)[:comments]
      assert_equal "Closing", @desk.detail(v2.id)[:slides].first["heading"]
      assert_equal "Check opening", @desk.detail(v1.id)[:comments].first["note"]
      assert_raises(ActiveRecord::RecordNotFound) { @desk.draft(@input.merge(previous_id: v1.id)) }
      assert_raises(Pundit::NotAuthorizedError) { @desk.publish(v2.id, reviewed: true) }
      assert_raises(Pundit::NotAuthorizedError) { @desk.export(v2.id) }
      @publisher.within do
        publisher = AgencyBriefings.new(@publisher)
        assert_raises(ActiveRecord::RecordNotFound) { publisher.publish(v1.id, reviewed: true) }
        assert_raises(WarehouseImport::Invalid) { publisher.publish(v2.id, reviewed: false) }
        pub = publisher.publish(v2.id, reviewed: true)
        publisher.comment(pub.id, position: 2, note: "Internal feedback")
        publisher.draft(@input.merge(previous_id: pub.id, title: "Not public yet"))
        @reader.within do
          reader = AgencyBriefings.new(@reader)
          assert_includes reader.list.pluck(:id), pub.id
          assert_raises(ActiveRecord::RecordNotFound) { reader.detail(v1.id) }
          data = reader.detail(pub.id)
          assert_equal [ pub.id ], data[:history].pluck(:id)
          assert_empty data[:comments]
          refute_includes data.to_json, "Presenter only"
          assert_raises(Pundit::NotAuthorizedError) { reader.draft(@input) }
          assert_raises(Pundit::NotAuthorizedError) { reader.comment(pub.id, position: 1, note: "Comment") }
          assert_raises(Pundit::NotAuthorizedError) { reader.export(pub.id) }
        end
      end
    end
  end

  test "only published positions can be shared, stopped or followed and expire after inactivity" do
    exercise do
      draft = @desk.draft(@input)
      assert_raises(ActiveRecord::RecordNotFound) { @desk.stage(draft.id) }
      @publisher.within do
        editor = AgencyBriefings.new(@publisher)
        id = editor.publish(draft.id, reviewed: true).id
        assert_raises(WarehouseImport::Invalid) { editor.broadcast(id, position: 3) }
        assert_raises(Pundit::NotAuthorizedError) { @desk.broadcast(id, position: 1) }
        editor.broadcast(id, position: 2)
        assert_equal 2, editor.stage(id)[:position]
        travel 16.minutes do
          assert_nil editor.stage(id)[:position]
        end
        editor.broadcast(id, position: nil)
        assert_nil editor.stage(id)[:position]
      end
    end
  end

  test "comparison charts resolve only workspace decisions and omit rationale" do
    exercise do
      plan = { staff: 1, hours: 2, review: 35, handover: 10, order: "deadline" }
      planner = AgencyReadiness.new(@author)
      token = planner.compare(plans: [ plan, plan.merge(staff: 2) ])[:token]
      saved = planner.save(token: token, reviewed: true, choice: "B", note: "Omit this from briefing")
      data = @input.merge(plan_id: saved.id, slides: [ @slide.merge(layout: "stress") ])
      id = @desk.draft(data).id
      result = @desk.detail(id)
      assert_equal "B", result[:source]["choice"]
      refute_includes result.to_json, "Omit this"
      assert_raises(ActiveRecord::RecordNotFound) { @desk.draft(data.merge(plan_id: id)) }
      other = member("analyst", "CID")
      other.within do
        desk = AgencyBriefings.new(other)
        assert_raises(ActiveRecord::RecordNotFound) { desk.detail(id) }
        assert_raises(ActiveRecord::RecordNotFound) { desk.draft(data) }
      end
    end
  end

  test "bound text, slide number and layouts before saving" do
    exercise do
      [ [], [ nil ], [ @slide ] * 13, [ @slide.merge(notes: "a" * 801) ], [ @slide.merge(layout: "script") ],
        [ @slide.merge(layout: "stress") ], [ @slide.merge(heading: " ") ] ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { @desk.draft(@input.merge(slides: bad)) }
      end
      assert_raises(Pundit::NotAuthorizedError) { AgencyBriefings.new(member) }
    end
  end
end
