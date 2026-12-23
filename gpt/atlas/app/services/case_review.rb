class CaseReview
  def initialize(member)
    @member = member
  end

  def start(title, warehouse, severity = nil)
    invalid unless %w[normal high critical].include?(severity.presence || "normal")
    Artifact.append!(@member, "case", title, {
      source: warehouse.id, owner: @member.user_id, severity: severity.presence || "normal", assessments: [], status: "open", archived: false, options: [], decisions: [], reviews: []
    })
  end

  def change(item, action, input)
    body = item.body.deep_dup
    source = Entity.find(body.fetch("source"))
    options = body.fetch("options")
    decision = body.fetch("decisions").last
    active = options.reject { |o| options.any? { |other| other["previous"] == o["id"] } }
    assessments = body["assessments"] ||= []
    invalid if body["archived"] && !%w[review reopen].include?(action)
    case action
    when "option"
      invalid unless body["status"] == "open" && input["cost"].to_s.match?(/\A\d{1,9}(\.\d{1,2})?\z/)
      previous = active.find { |o| o["id"] == input["previous"] } if input["previous"].present?
      invalid if input["previous"].present? && !previous
      days = input["days"].presence || "7"
      currency = input["currency"].presence || "USD"
      invalid unless days.to_s.match?(/\A[1-9]\d{0,2}\z/) && days.to_i <= 365 && %w[USD INR EUR GBP].include?(currency)
      options << { "previous" => previous&.fetch("id"), "version" => previous ? previous.fetch("version", 1) + 1 : 1,
        "evidence" => { "warehouse" => source.id, "revision" => source.revision, "unit" => "carton" }, "id" => SecureRandom.uuid, "name" => text(input, "name"), "assumptions" => text(input, "assumptions"),
        "cost" => input["cost"].to_s, "currency" => currency, "days" => days.to_i, "revision" => source.revision,
        "baseline" => source.cartons, "author" => @member.user_id }
    when "validate", "select"
      option = active.find { |candidate| candidate["id"] == input["option"] }
      invalid unless option && body["status"] == "open" && option["revision"] == source.revision
      if action == "validate"
        invalid if option["reviewer"]
        assessments << { id: SecureRandom.uuid, option: option["id"], metric: "cost", value: option["cost"],
          unit: option["currency"], days: option["days"], method: text(input, "method"), reviewer: @member.user_id,
          status: "validated", at: Time.current }
        option["reviewer"] = @member.user_id
        option["method"] = text(input, "method")
      else
        raise Pundit::NotAuthorizedError unless @member.role == "publisher"
        invalid unless option["reviewer"]
        invalid if decision && decision["option"] == option["id"]
        alternatives = active.select { |o| o.values_at("revision", "currency", "days") == option.values_at("revision", "currency", "days") }
        body["decisions"] << { id: SecureRandom.uuid, replaces: decision&.fetch("id", nil), option: option["id"], approver: @member.user_id,
          rationale: text(input, "rationale"), at: Time.current, alternatives: alternatives.pluck("id") }
        body["review_due"] = 7.days.from_now.to_date
      end
    when "resolve"
      invalid unless decision && body["status"] == "open"
      body["status"] = "resolved"
      body["resolution"] = { at: Time.current, owner: @member.user_id, decision: decision["id"] }
    when "archive"
      invalid unless body["status"] == "resolved"
      body["archived_at"] = Time.current
      body["archived"] = true
    when "review"
      invalid unless decision && body["review_due"]
      body["reviews"] << { deviations: input["deviations"].present? ? text(input, "deviations") : nil, due: body["review_due"], outcome: text(input, "outcome"), author: @member.user_id, decision: decision, at: Time.current }
      body["review_due"] = nil
    when "reopen"
      invalid unless body["status"] == "resolved"
      body.merge!("archived_at" => nil, "archived" => false, "status" => "open")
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
