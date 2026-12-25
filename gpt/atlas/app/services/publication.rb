class Publication
  def initialize(member)
    @member = member
  end

  def self.dependencies(body)
    [ body.fetch("snapshot"), *body.fetch("scenes").pluck("record") ].uniq { |row| row.fetch("id") }
  end

  def self.visible_sources?(item)
    ids = dependencies(item.body).pluck("id")
    Entity.where(id: ids).count == ids.size
  end

  def self.audience(item)
    rows = dependencies(item.body)
    current = Entity.where(id: rows.pluck("id"), finance: false).pluck(:id, :revision).to_h
    return { ready: false } if item.finance || current.size != rows.size
    { ready: true, sources: current.size, changed: rows.count { |row| current[row["id"]] != row["revision"] } }
  end

  def capture(title, text, source, kind)
    raise WarehouseImport::Invalid, "Invalid document type" unless %w[dossier deck].include?(kind)
    snapshot = RecordView.summary(source)
    snapshot["captured_at"] = Time.current
    Artifact.append!(@member, kind, title, {
      source: source.id, state: "draft", text: text, snapshot: snapshot, scenes: [], active: 0
    }, finance: source.finance)
  end

  def revise(item, action, input)
    body = item.body.deep_dup
    scenes = body.fetch("scenes")
    case action
    when "add_block", "edit_block"
      raise WarehouseImport::Invalid, "Edit an unpublished dossier draft" unless item.kind == "dossier" && body["state"] == "draft"
      blocks = body["blocks"] ||= []
      if action == "add_block"
        kind = input["block_kind"]
        raise WarehouseImport::Invalid, "Unsupported block or block limit reached" unless %w[heading paragraph list citation].include?(kind) && blocks.size < 50
        block = { "id" => SecureRandom.uuid, "kind" => kind }
        blocks << block
      else
        block = blocks.find { |entry| entry["id"] == input["block_id"] }
        raise ActiveRecord::StaleObjectError.new(item, "edit") unless block && input["expected"] == block.fetch("version")
      end
      block.merge!("version" => SecureRandom.uuid, "text" => content(input), "author" => @member.user_id, "edited_at" => Time.current)
    when "restore"
      version = Artifact.where(kind: item.kind, stream_id: item.stream_id).find(input["version"])
      body = version.body.deep_dup.except("published_at").merge("state" => "draft", "restored_from" => version.id)
      body.fetch("blocks", []).each { |entry| entry["version"] = SecureRandom.uuid }
    when "edit"
      body["text"] = content(input)
      body["state"] = "draft"
    when "branch"
      return Artifact.append!(@member, "branch", item.title,
        { parent: item.id, base_text: body["text"], stream: item.stream_id, text: content(input), source: body["source"] }, personal: true, finance: item.finance)
    when "merge"
      branch = Artifact.where(kind: "branch", private_to: @member.user_id).find(input["branch"])
      raise ActiveRecord::StaleObjectError.new(item, "merge") unless branch.body["parent"] == item.id
      body["text"] = branch.body["text"]
      body["state"] = "draft"
    when "comment"
      return Artifact.append!(@member, "comment", item.title, {
        parent: item.id, stream: item.stream_id, source: body["source"], text: content(input),
        region: input["region"].to_s.first(80)
      }, finance: item.finance)
    when "reattach"
      original = Artifact.where(kind: "comment").heads.find(input["comment"])
      raise Pundit::NotAuthorizedError unless original.body["stream"] == item.stream_id && original.author_id == @member.user_id
      region = input["region"].to_s.strip
      raise WarehouseImport::Invalid, "Choose the new section or scene" unless region.size.between?(1, 80)
      moved = original.body.merge("parent" => item.id, "region" => region, "previous_anchor" => original.body["parent"])
      return Artifact.append!(@member, "comment", item.title, moved, previous: original, finance: item.finance)
    when "slide"
      raise WarehouseImport::Invalid, "Choose an editable deck" unless item.kind == "deck" && scenes.size < 50
      warehouse = Entity.where(kind: "warehouse").find(input["warehouse"])
      raise Pundit::NotAuthorizedError if warehouse.finance
      layout = input["layout"].presence || "map"
      raise WarehouseImport::Invalid, "Choose a scene layout" unless %w[map metric split].include?(layout)
      scenes << { "layout" => layout, "id" => SecureRandom.uuid, "text" => content(input), "record" => RecordView.summary(warehouse),
        "time" => Time.current, "label_policy" => "warehouse_code", "inspection" => warehouse.inspection, "projection" => "EPSG:4326", "style" => "schematic-v1", "zoom" => 12, "bounds" => [ 71.95, 22.95, 72.25, 23.25 ] }
      body["state"] = "draft"
    when "speaker_note"
      scene = scenes.find { |entry| entry["id"] == input["scene"] }
      raise WarehouseImport::Invalid, "Unknown scene" unless item.kind == "deck" && scene
      source_ids = self.class.dependencies(body).pluck("id")
      raise ActiveRecord::RecordNotFound unless Entity.where(id: source_ids).count == source_ids.size
      previous = self.class.notes(@member, item).find_by("body->>'scene' = ?", scene["id"])
      return Artifact.append!(@member, "speaker_note", "Presenter notes",
        { stream: item.stream_id, scene: scene["id"], text: content(input) },
        previous: previous, personal: true, finance: item.finance)
    when "move", "present"
      index = scenes.index { |scene| scene["id"] == input["scene"] }
      raise WarehouseImport::Invalid, "Unknown scene" unless index
      if action == "move"
        previous = scenes.fetch(body["active"])
        scenes.unshift(scenes.delete_at(index))
        body["active"] = scenes.index(previous)
        body["state"] = "draft"
      else
        body["active"] = index
      end
    when "submit"
      raise WarehouseImport::Invalid, "Draft required" unless body["state"] == "draft"
      body["state"] = "in_review"
    when "publish"
      raise Pundit::NotAuthorizedError unless @member.role == "publisher" && item.author_id != @member.user_id
      raise WarehouseImport::Invalid, "Review required" unless body["state"] == "in_review"
      raise Pundit::NotAuthorizedError unless self.class.audience(item)[:ready]
      body["state"] = "published"
      body["published_at"] = Time.current
    else raise WarehouseImport::Invalid, "Unknown operation"
    end
    ids = [ body["source"], *body.fetch("scenes").map { |scene| scene.dig("record", "id") } ].uniq
    raise ActiveRecord::RecordNotFound unless Entity.where(id: ids).count == ids.size
    Artifact.append!(@member, item.kind, item.title, body, previous: item)
  end

  def self.notes(member, item)
    Artifact.where(kind: "speaker_note", private_to: member.user_id).where("body->>'stream' = ?", item.stream_id).heads
  end

  private

  def content(input)
    text = input["text"]
    raise WarehouseImport::Invalid, "Enter up to 8,000 characters" unless text.is_a?(String) && text.strip.size.between?(1, 8000)
    text.strip
  end
end
