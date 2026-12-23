class CaseReview
  def initialize(member)
    @member = member
  end

  def start(title, warehouse)
    Artifact.append!(@member, "case", title, {
      source: warehouse.id, status: "open", archived: false, options: [], decisions: [], reviews: []
    })
  end

  def change(item, action, input)
    body = item.body.deep_dup
    source = Entity.find(body.fetch("source"))
    options = body.fetch("options")
    decision = body.fetch("decisions").last
    invalid if body["archived"] && !%w[review reopen].include?(action)
    case action
    when "option"
      invalid unless body["status"] == "open" && input["cost"].to_s.match?(/\A\d{1,9}(\.\d{1,2})?\z/)
      options << { "id" => SecureRandom.uuid, "name" => text(input, "name"), "assumptions" => text(input, "assumptions"),
        "cost" => input["cost"].to_s, "currency" => "USD", "days" => 7, "revision" => source.revision,
        "baseline" => source.cartons, "author" => @member.user_id }
    when "validate", "select"
      option = options.find { |candidate| candidate["id"] == input["option"] }
      invalid unless option && body["status"] == "open" && option["revision"] == source.revision
      if action == "validate"
        option["reviewer"] = @member.user_id
        option["method"] = text(input, "method")
      else
        raise Pundit::NotAuthorizedError unless @member.role == "publisher"
        invalid unless option["reviewer"]
        body["decisions"] << { option: option["id"], approver: @member.user_id,
          rationale: text(input, "rationale"), at: Time.current, alternatives: options.pluck("id") }
        body["review_due"] = 7.days.from_now.to_date
      end
    when "resolve"
      invalid unless decision && body["status"] == "open"
      body["status"] = "resolved"
    when "archive"
      invalid unless body["status"] == "resolved"
      body["archived"] = true
    when "review"
      invalid unless decision && body["review_due"]
      body["reviews"] << { outcome: text(input, "outcome"), author: @member.user_id, decision: decision, at: Time.current }
      body["review_due"] = nil
    when "reopen"
      body.merge!("archived" => false, "status" => "open")
    else invalid
    end
    Artifact.append!(@member, "case", item.title, body, previous: item)
  end

  private

  def text(input, key)
    value = input[key]
    invalid unless value.is_a?(String) && value.strip.length.between?(1, 1500)
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check case status, option inputs and current warehouse revision"
  end
end
