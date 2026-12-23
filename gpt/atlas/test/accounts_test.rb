require_relative "test_helper"

class AccountsTest < ActiveSupport::TestCase
  test "T02 invitation, recovery and single use" do
    admin = member("administrator")
    admin.within do |ws|
      email = "local-#{SecureRandom.hex(8)}@example.invalid"
      code = AccessCode.issue!(email: email, role: "reader", workspace: ws)
      token = Rails.root.join("tmp/mail-test", "#{code.id}.txt").read.lines.last.strip
      password = SecureRandom.hex(16)
      user = AccessCode.redeem!(email: email, token: token, password: password)
      assert_equal "reader", user.memberships.first.role
      assert_raises(ActiveRecord::RecordNotFound) { AccessCode.redeem!(email: email, token: token, password: password) }
      session = Session.create!(user_id: user.id, expires_at: 1.hour.from_now)
      recovery = AccessCode.issue!(email: email, workspace: ws)
      token = Rails.root.join("tmp/mail-test", "#{recovery.id}.txt").read.lines.last.strip
      AccessCode.redeem!(email: email, token: token, password: SecureRandom.hex(16))
      assert_not Session.exists?(session.id)
      assert_not user.reload.authenticate(password)
      raise ActiveRecord::Rollback
    end
  end
end
