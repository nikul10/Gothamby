require_relative "test_helper"

class AgencyReviewTest < ActiveSupport::TestCase
  def exercise(portal)
    author = member("analyst", portal)
    author.within do
      yield author, AgencyRegister.new(author), AgencyLibrary.new(author)
      raise ActiveRecord::Rollback
    end
  end

  test "timeline searches the entire stream and comparison uses exact revisions" do
    exercise("Defence") do |author, book, library|
      start = book.create(title: "Pump", family: "Water", note: "A 50% test")
      work = book.change(start.id, operation: "Schedule service", hours: 7, note: "A 501 test")
      library.save(title: "Plan", record_id: work.id, reviewed: true, pages: [ "Work order" ], format: "Text")
      review = AgencyReview.new(author, start.stream_id)
      assert_equal [ start.id ], review.timeline(q: "50%")[:events].pluck(:id)
      assert_equal 1, review.timeline(q: "work ORDER", group: "documents")[:total]
      assert_equal 0, review.timeline(q: "order", group: "records")[:total]
      assert_raises(WarehouseImport::Invalid) { review.timeline(q: [ "bad" ]) }
      diff = review.compare(from: "1", to: "2")
      assert_equal work.id, diff[:later][:id]
      assert_includes diff[:changes], { label: "Service hours", before: nil, after: "7" }
      assert_includes diff[:changes], { label: "Status", before: "Ready", after: "Service" }
      assert_raises(WarehouseImport::Invalid) { review.compare(from: "2", to: "1") }
      assert_raises(ActiveRecord::RecordNotFound) { review.compare(from: "1", to: "3") }
    end
  end

  test "case graph connects repeated seal labels without asserting identity or crossing workspaces" do
    exercise("CID") do |author, book, library|
      files = %w[Left Right Third].map do |name|
        row = book.create(title: name, note: "Intake")
        book.change(row.id, operation: "Register exhibit", description: "Training item", seal: name == "Third" ? "C-334" : "AB-888", note: "Registered")
      end
      doc = library.save(title: "Receipt", record_id: files.first.id, reviewed: true, pages: [ "Exercise" ], format: "Text")
      item = book.change(files.first.id, operation: "Video observation", source: "training-flight-v1", tag: "Review", time_ms: 1000, note: "Compare")
      review = AgencyReview.new(author, item.stream_id)
      data = review.overview
      assert_equal 1, data[:documents]
      assert_equal [ files[1].id ], data[:connections].select { |n| n[:type] == "Record" }.pluck(:id)
      assert_includes data[:connections].pluck(:relation), "Shared label · AB-888"
      assert_equal 4, review.timeline({})[:total]
      assert_equal doc.id, review.timeline(group: "documents")[:events].first[:id]
      assert_equal item.id, review.timeline(group: "video")[:events].first[:id]
      assert_equal 1, review.timeline(order: "asc")[:events].first[:revision]
      assert_raises(WarehouseImport::Invalid) { review.timeline(page: "-1") }
      other = member("analyst", "Police")
      other.within { assert_raises(ActiveRecord::RecordNotFound) { AgencyReview.new(other, item.stream_id) } }
    end
  end

  test "police report is a frozen searchable snapshot and the timeline paginates beyond it" do
    exercise("Police") do |author, book, library|
      row = book.create(title: "Exercise", category: "Lost property", priority: "Urgent", note: "Initial")
      first = row
      13.times do |i|
        row = book.change(row.id, operation: i.zero? ? "Assign" : "Hand over", desk: i.even? ? "Community desk" : "Traffic desk", note: "Step #{i}")
      end
      review = AgencyReview.new(author, row.stream_id)
      assert_equal [ 2, 1 ], review.timeline(page: "2")[:events].pluck(:revision)
      assert_equal 10, review.overview[:draft][:references].length
      input = { record_id: row.id, reviewed: true, note: "Recheck returning items" }
      assert_raises(WarehouseImport::Invalid) { review.save(input.merge(reviewed: false)) }
      assert_raises(WarehouseImport::Invalid) { review.save(input.merge(record_id: first.id)) }
      report = review.save(input.merge(text: "Untrusted replacement"))
      book.change(row.id, operation: "Resolve", note: "Complete")
      new_review = AgencyReview.new(author, first.stream_id)
      assert_equal row.revision, new_review.overview[:reported_revision]
      assert_equal 1, new_review.overview[:reports]
      assert_equal 0, new_review.overview[:documents]
      assert_equal row.id, library.source(report.id)[:linked][:id]
      text = report.reload.body["pages"].first
      assert_includes text, "Handovers · 12"
      assert_includes text, "Status · Assigned"
      refute_includes text, "Untrusted"
      assert_equal report.id, AgencyDiscovery.new(author).call(mode: "search", question: "Recheck returning", scope: "documents")[:sources].first[:id]
      assert AgencyReportPdf.render(report).start_with?("%PDF-")
      reader = member("reader", "Police")
      reader.within { assert_raises(Pundit::NotAuthorizedError) { AgencyReview.new(reader, first.stream_id).save(input) } }
    end
  end

  test "defence brief includes service and task sources but excludes peer notes" do
    exercise("Defence") do |author, book, _|
      pair = 2.times.map { |i| book.create(title: "Filter #{i}", family: "Water", note: "Setup #{i}") }
      unit = book.change(pair[0].id, operation: "Schedule service", hours: 7, note: "Inspect")
      task = book.change(unit.id, operation: "Add follow-up", owner: author.id, subject: "Inspect pump", due: 3.hours.from_now.utc.iso8601, note: "Verify")
      review = AgencyReview.new(author, task.stream_id)
      data = review.overview
      assert_includes data[:draft][:text], "7 hours"
      assert_includes data[:draft][:text], "Inspect pump"
      refute_includes data[:draft][:text], "Setup 1"
      assert_includes data[:connections].pluck(:id), pair[1].id
      assert_equal [ task.id ], review.timeline(group: "tasks")[:events].pluck(:id)
    end
  end
end
