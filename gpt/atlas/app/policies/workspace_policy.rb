class WorkspacePolicy
  def initialize(membership, workspace)
    @role = membership.role if membership.active? && membership.workspace_id == workspace.id
  end

  def read? = %w[reader analyst publisher steward].include?(@role)
  def import? = %w[analyst steward].include?(@role)
  def publish? = %w[analyst publisher].include?(@role)
  def audit? = @role == "auditor"
  def review? = @role == "steward"
end
