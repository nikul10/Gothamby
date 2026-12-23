class Artifact < ApplicationRecord
  scope :heads, -> {
    where(id: select("DISTINCT ON (stream_id) artifacts.id").reorder(:stream_id, revision: :desc))
  }

  def self.append!(member, kind, title, body, previous: nil, personal: false, finance: false)
    ws = member.workspace
    attributes = previous ? { stream_id: previous.stream_id, revision: previous.revision + 1 } : {}
    raise ArgumentError, "Invalid revision" if previous && previous.kind != kind
    create!(**ws.scope_ids, **attributes, kind: kind, title: title, body: body,
      private_to: personal ? member.user_id : previous&.private_to,
      finance: finance || !!previous&.finance, author_id: member.user_id, watermark: ws.watermark)
  end

  def snapshot
    slice(:id, :kind, :stream_id, :revision, :title, :body, :created_at, :watermark, :author_id)
  end
end
