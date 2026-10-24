import api from "../api/api";
import { request } from "../api/request";

// Admin-only (non-admin tokens get a 403). Agent ids here are USER ids
// (users.user_id) — not commission_agents.agent_id.
//
// Agent rows come back as users: { user_id, role, name, phone, cnic, email,
// active_status, created_at, updated_at }. There is no separate approval
// field: a new signup is active_status=false until approved, and a
// suspended agent is ALSO false, so "pending" and "suspended" can't be told
// apart except via getPendingAgents().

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
  // still pending approval as well as suspended ones.
  const result = await request(api.get("/api/admin/agents"));
  if (!result.data || !status) return result;
  const wantActive = status === "active";
  return {
    data: result.data.filter((a) => a.active_status === wantActive),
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
  // suspend / reinstate an ALREADY-approved agent
  return request(
    api.patch(`/api/admin/agents/${userId}/status`, { active_status: Boolean(active) })
  );
}
