class AccessCode < ApplicationRecord
  ROLES = %w[reader analyst steward publisher auditor].freeze

  def self.issue!(email:, workspace:, role: nil)
    raise Pundit::NotAuthorizedError unless Rails.env.local?
    address = email.to_s.strip.downcase
    raise WarehouseImport::Invalid, "Use a fictional example.invalid email" unless address.match?(/\A[a-z0-9._+-]{1,64}@example\.invalid\z/)
    raise WarehouseImport::Invalid, "Unsupported role" if role && !ROLES.include?(role)
    raw = SecureRandom.urlsafe_base64(32)
    inside(raw) do |digest|
      row = create!(email: address, workspace: workspace, role: role, digest: digest, expires_at: 15.minutes.from_now)
      path = Rails.root.join("tmp", "mail-#{Rails.env}")
      FileUtils.mkdir_p(path, mode: 0700)
      File.chown(Rails.root.stat.uid, Rails.root.stat.gid, path) if Process.uid.zero?
      file = path.join("#{row.id}.txt")
      File.write(file, "#{address}\n#{raw}\n", mode: "wx", perm: 0600)
      File.chown(Rails.root.stat.uid, Rails.root.stat.gid, file) if Process.uid.zero?
      row
    end
  end

  belongs_to :workspace

  def self.redeem!(email:, token:, password:)
    raise WarehouseImport::Invalid, "Use 12 to 72 bytes for the password" unless password.is_a?(String) && password.bytesize.between?(12, 72)
    inside(token) do |digest|
      code = lock.find_by!(digest: digest, email: email.to_s.downcase.strip, redeemed_at: nil, expires_at: Time.current..)
      if code.role
        raise WarehouseImport::Invalid, "Account already exists" if User.exists?(email: code.email)
        user = User.create!(email: code.email, password: password)
        Membership.create!(user: user, workspace_id: code.workspace_id, role: code.role)
      else
        user = User.find_by!(email: code.email)
        user.memberships.current.find_by!(workspace_id: code.workspace_id)
        user.update!(password: password)
        Session.where(user_id: user.id).delete_all
      end
      code.update!(redeemed_at: Time.current)
      user
    end
  end

  def self.inside(raw)
    transaction do
      digest = Digest::SHA256.hexdigest(raw.to_s)
      connection.exec_query("SELECT set_config('atlas.code', $1, true)", "Bind code", [ digest ])
      yield digest
    ensure
      connection.execute("SELECT set_config('atlas.code', '', true)") unless connection.raw_connection.transaction_status == PG::PQTRANS_INERROR
    end
  end
end
