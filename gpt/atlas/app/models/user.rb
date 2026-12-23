class User < ApplicationRecord
  has_secure_password reset_token: false
  has_many :memberships
end
