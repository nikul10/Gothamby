class MediaSample
  def self.root = Rails.root.join("storage/demo")
  def self.original = root.join("review.mp4")

  def self.segment(member, record, input)
    first = Integer(input[:start])
    last = Integer(input[:finish])
    raise ArgumentError unless first.between?(0, 9) && last.between?(first + 1, 10)
    raise ActiveRecord::RecordNotFound unless original.file?
    Artifact.append!(member, "clip", input.require(:title).to_s.first(100),
      { start: first, finish: last, source: record.id, source_revision: record.revision,
        checksum: Digest::SHA256.file(original).hexdigest, expires: 30.minutes.from_now.iso8601 }, finance: record.finance)
  rescue ArgumentError, TypeError
    raise WarehouseImport::Invalid, "Use whole seconds within the source duration"
  end

  def self.derivative(item)
    data = item.body
    Entity.find(data.fetch("source"))
    raise ActiveRecord::RecordNotFound unless Time.iso8601(data["expires"]).future? && original.file? &&
      Digest::SHA256.file(original).hexdigest == data["checksum"]
    root.join("clip-#{Integer(data['start'])}-#{Integer(data['finish'])}.mp4")
  end
end
