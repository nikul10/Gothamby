# One current follow-up per record. Earlier tasks survive in immutable revisions.
class AgencyFollowUp
  OPERATIONS = [ "Add follow-up", "Accept follow-up", "Complete follow-up", "Reassign follow-up", "Cancel follow-up" ].freeze
  OPEN = %w[Assigned Accepted].freeze

  def self.candidates(member)
    Membership.current.where(workspace_id: member.workspace_id, role: %w[analyst publisher]).order(:role, :id)
  end

  def initialize(member)
    @member = member
  end

  def apply(body, input)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @member.workspace).publish?
    invalid if %w[Resolved Closed].include?(body["state"])
    task = body["follow_up"]
    active = OPEN.include?(task&.fetch("state"))
    case input[:operation]
    when "Add follow-up"
      invalid if active
      subject = input[:subject]
      invalid unless subject.is_a?(String) && subject.strip.length.between?(1, 120) && !subject.match?(/[[:cntrl:]]/)
      body["follow_up"] = { "id" => SecureRandom.uuid, "creator" => @member.id, "subject" => subject.strip }.merge(assignment(input))
    when "Accept follow-up", "Complete follow-up"
      invalid unless active
      raise Pundit::NotAuthorizedError unless task["owner"] == @member.id
      if input[:operation] == "Accept follow-up"
        invalid unless task["state"] == "Assigned"
        task["state"] = "Accepted"
      else
        invalid unless task["state"] == "Accepted"
        task["state"] = "Completed"
      end
    when "Reassign follow-up", "Cancel follow-up"
      invalid unless active
      raise Pundit::NotAuthorizedError unless task["creator"] == @member.id || @member.role == "publisher"
      if input[:operation] == "Reassign follow-up"
        task.merge!(assignment(input))
      else
        task["state"] = "Cancelled"
      end
    else invalid
    end
  end

  # A private, time-only event. No names, user-supplied text, URLs or locations.
  def calendar(record)
    task = record.body["follow_up"]
    raise Pundit::NotAuthorizedError unless task && task["owner"] == @member.id && OPEN.include?(task["state"])
    [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ATLAS//Training reminders//EN",
      "BEGIN:VEVENT", "UID:#{task.fetch("id")}@atlas.invalid",
      "DTSTAMP:#{record.created_at.utc.strftime("%Y%m%dT%H%M%SZ")}",
      "DTSTART:#{Time.iso8601(task.fetch("due")).utc.strftime("%Y%m%dT%H%M%SZ")}",
      "SEQUENCE:#{record.revision}", "CLASS:PRIVATE", "TRANSP:TRANSPARENT",
      "SUMMARY:ATLAS follow-up #{record.stream_id.first(8).upcase}",
      "END:VEVENT", "END:VCALENDAR", ""
    ].join("\r\n")
  end

  private

  def assignment(input)
    target = input[:owner]
    invalid unless target.is_a?(String) && target.match?(/\A[0-9a-f-]{36}\z/)
    # WorkspaceController serializes grants and record changes with the same workspace lock.
    recipient = self.class.candidates(@member).find_by(id: target)
    invalid unless recipient&.permitted?
    due = input[:due]
    invalid unless due.is_a?(String) && due.match?(/\A\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z\z/)
    instant = Time.iso8601(due)
    invalid unless instant > Time.current && instant <= 90.days.from_now && instant.strftime("%FT%T") == due.first(19)
    { "owner" => recipient.id, "state" => "Assigned", "due" => instant.utc.iso8601(3) }
  rescue ArgumentError
    invalid
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the current follow-up, eligible owner and deadline within the next 90 days."
  end
end
