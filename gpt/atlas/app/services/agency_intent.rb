# A small supervised nearest-neighbour model. The training set contains only
# synthetic phrases. Output is a fixed report identifier or an abstention.
class AgencyIntent
  SHARED = {
    soon: [ "follow-ups due in the next 24 hours", "upcoming deadlines", "tasks due soon", "what is due in the next 24 hours" ],
    overdue: [ "overdue follow ups", "overdue tasks", "what tasks are late", "missed deadlines", "past due followups", "what work is overdue" ],
    mine: [ "my tasks", "show my follow ups", "work assigned to me", "my open assignments", "show my work" ],
    today: [ "today shift summary", "today activity", "what changed today", "today handover report", "today updates" ],
    video: [ "video notes", "show video observations", "field review clips", "recorded video observations" ]
  }.freeze
  EXAMPLES = {
    "Police" => {
      waiting: [ "reports waiting", "reports waiting for a desk", "complaints waiting for a desk", "incidents awaiting assignment", "unassigned complaints", "reports still in intake", "unassigned incidents", "waiting for first assignment", "unassigned reports" ],
      urgent: [ "open urgent incidents", "urgent reports", "urgent complaints still open", "urgent incidents unresolved", "high priority reports" ],
      open: [ "unresolved reports", "unresolved complaints", "open reports", "open incidents", "active incidents" ]
    },
    "CID" => {
      missing: [ "case files without exhibits", "missing evidence", "files with no exhibits", "cases have incomplete evidence documentation", "case files have incomplete evidence documentation", "case files missing exhibits", "open files with no exhibits", "no evidence registered" ],
      transfers: [ "pending custody transfers", "exhibits awaiting receipt", "which seals are in transfer", "pending receipts", "unaccepted transfers" ],
      open: [ "open cases", "active case files", "which files are open" ]
    },
    "Defence" => {
      maintenance: [ "equipment needs maintenance", "units need maintenance", "equipment requires maintenance", "units in service", "workshop backlog", "total repair hours", "equipment awaiting repair", "units under maintenance" ],
      ready: [ "equipment ready", "available units", "available relief units", "units ready for use", "which relief equipment is ready" ]
    }
  }.freeze
  STOP = %w[a all an and are at be been by can could do does find for from give has have how i in is list many much of on our please provide show tell that the there these this to us was what which who with would you generate].freeze

  def initialize(portal)
    @samples = SHARED.merge(EXAMPLES.fetch(portal)).flat_map do |label, phrases|
      phrases.map { |phrase| [ label, terms(phrase) ] }
    end
    frequency = @samples.flat_map(&:last).tally
    @idf = frequency.transform_values { |n| 1 + Math.log((1 + @samples.size).fdiv(n + 1)) }
  end

  def predict(question)
    words = terms(question)
    # Unknown qualifiers, negations and ambiguous intents must never silently
    # broaden a report. Let the caller offer literal search instead.
    return if words.empty? || words.any? { |w| !@idf.key?(w) }
    return if words.length == 1 && !%w[waiting urgent open overdue pending ready].include?(words.first)
    vector = normalized(words)
    scores = Hash.new(0.0)
    @samples.each do |label, tokens|
      score = normalized(tokens).sum { |w, weight| weight * vector.fetch(w, 0.0) }
      scores[label] = [ scores[label], score ].max
    end
    best, second = scores.sort_by { |_, score| -score }
    return if best.last < 0.66 || best.last - second.last <= 0.12
    return unless @samples.any? { |label, tokens| label == best.first && (words - tokens).empty? }
    best.first
  end

  def terms(text)
    text.downcase.gsub(/follow[- ]?ups?/, "followup").gsub(/today['’]s/, "today")
      .scan(/[[:alnum:]]+/).reject { |s| STOP.include?(s) }.map { |s| s.sub(/s\z/, "") }.uniq
  end

  private

  def normalized(tokens)
    norm = Math.sqrt(tokens.sum { |word| @idf.fetch(word)**2 })
    tokens.to_h { |w| [ w, @idf.fetch(w) / norm ] }
  end
end
