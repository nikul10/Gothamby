# Fictional training records. Seed each new workspace exactly once.
module AgencyDemo
  def self.populate(ws)
    return if Artifact.where(**ws.scope_ids).exists?
    analyst = ws.memberships.find_by!(role: "analyst")
    book = AgencyRegister.new(analyst)
    case ws.portal
    when "Police"
      [
        [ "Community centre access request", "Public assistance", "Urgent", nil ],
        [ "Lost travel bag at reception", "Lost property", "Routine", "Property office" ],
        [ "Damaged crossing sign", "Traffic report", "Urgent", "Traffic desk" ],
        [ "Event permit enquiry", "Service request", "Routine", nil ],
        [ "Returned training ID", "Lost property", "Routine", "Property office" ],
        [ "Neighbourhood meeting request", "Public assistance", "Routine", "Community desk" ]
      ].each_with_index do |(title, category, priority, desk), index|
        item = book.create(title: title, category: category, priority: priority, note: "Exercise report received at the public counter. Confirm the next step with the responsible desk.")
        next unless desk
        item = book.change(item.id, operation: "Assign", desk: desk, note: "Routed for follow-up by the assigned desk.")
        book.change(item.id, operation: "Resolve", note: "Return receipt recorded.") if index == 4
      end
    when "CID"
      [
        [ "Archive reconciliation", "ARC-014", "Sealed inventory sheet" ],
        [ "Document integrity review", "DOC-008", "Training document envelope" ],
        [ "Storage register discrepancy", "REG-021", "Copy of the register" ],
        [ "Records return review", nil, nil ]
      ].each_with_index do |(title, seal, description), index|
        item = book.create(title: title, note: "Training file opened for independent records review.")
        next unless seal
        item = book.change(item.id, operation: "Register exhibit", seal: seal, description: description, note: "Packaging checked and seal recorded.")
        next unless index.zero?
        book.change(item.id, operation: "Offer transfer", seal: seal, recipient: ws.memberships.find_by!(role: "publisher").id,
          note: "Awaiting receipt by the review desk.")
      end
    when "Defence"
      { "Power" => [ "Backup generator", 4, 8 ], "Medical" => [ "Medical refrigerator", 3, 6 ],
        "Water" => [ "Water filter", 2, 5 ], "Transport" => [ "Relief van", 7 ] }.each do |family, (name, *hours)|
        5.times do |i|
          item = book.create(title: "#{name} · 0#{i + 1}", family: family, note: "Disaster relief training inventory.")
          book.change(item.id, operation: "Schedule service", hours: hours[i], note: "Routine workshop inspection and functional check.") if hours[i]
        end
      end
    end
  end
end
