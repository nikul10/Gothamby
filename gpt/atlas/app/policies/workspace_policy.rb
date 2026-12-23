class WorkspacePolicy
  def initialize(membership, workspace)
    @member = membership
    @role = membership.role if membership.permitted? && membership.workspace_id == workspace.id
  end

  def administer? = @role == "administrator"
  def export? = read? && @member.can_export?
  def read? = %w[reader analyst publisher steward].include?(@role)
  def import? = %w[analyst steward].include?(@role)
  def publish? = %w[analyst publisher].include?(@role)
  def audit? = @role == "auditor"
  def review? = @role == "steward"
end
