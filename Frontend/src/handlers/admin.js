import api from "../api/api";
import { request } from "../api/request";

// Admin-only (non-admin tokens get a 403). Agent ids here are USER ids
// (users.user_id) — not commission_agents.agent_id.
//
// Agent rows come back as users: { user_id, role, name, phone, cnic, email,
// active_status, is_approved, created_at, updated_at }.

export async function getDashboardStats() {
  // AdminDashboard.jsx — system-wide aggregates. No formal schema on the
  // backend yet, so the exact response shape isn't guaranteed.
  return request(api.get("/api/admin/dashboard"));
}

export async function getPendingAgents() {
  // agents awaiting approval
  return request(api.get("/api/admin/agents/pending"));
}

export async function getAgents(status) {
  // status: "active" | "inactive" | undefined (all). Filtered client-side —
  // the backend only returns the full list. NOTE "inactive" includes agents
  // that have been approved but are currently suspended.
  const result = await request(api.get("/api/admin/agents"));
  if (!result.data || !status) return result;
  const wantActive = status === "active";
  return {
    data: result.data.filter(
      (agent) => agent.is_approved && agent.active_status === wantActive
    ),
    error: null,
  };
}

export async function approveAgent(userId) {
  return request(api.post(`/api/admin/agents/${userId}/approve`));
}

export async function rejectAgent(userId) {
  // Deletes the pending agent outright (only valid before approval).
  // The backend takes no rejection reason, so none is sent.
  return request(api.delete(`/api/admin/agents/${userId}/reject`));
}

export async function setAgentActive(userId, active) {
  // suspend / reinstate an already-approved agent
  return request(
    api.patch(`/api/admin/agents/${userId}/status`, { active_status: Boolean(active) })
  );
}
