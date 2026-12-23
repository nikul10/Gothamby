class StockCount < ApplicationRecord
  belongs_to :entity
  validates :reason, length: { in: 1..500 }, presence: true
  validates :cartons, numericality: { only_integer: true, in: 0..2147483647 }
  validates :effective_on, comparison: { less_than_or_equal_to: -> { Date.current } }

  def self.at(effective:, known:)
    where(effective_on: ..effective, created_at: ..known).order(effective_on: :desc, revision: :desc).first
  end
end
