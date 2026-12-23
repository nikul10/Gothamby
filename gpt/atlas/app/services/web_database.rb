class WebDatabase
  # Establish the bounded server pool and load schema metadata before the
  # first concurrent requests. No data or session context is preloaded.
  def self.prepare!
    pool = ApplicationRecord.connection_pool
    leases = []
    pool.with_connection do
      [ Entity, Batch, StockCount, Artifact, Membership, Session, Workspace ].each(&:columns)
    end
    [ pool.size - pool.stat[:busy], 10 ].min.times do
      leases << pool.checkout
      leases.last.verify!
    end
  ensure
    leases&.each { |connection| pool.checkin(connection) }
  end
end
