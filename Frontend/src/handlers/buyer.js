import api from "../api/api";
import { requestSafe } from "../api/request";

// Buyers are registered and managed BY the commission agent — they don't
// log in. Every endpoint is scoped to the calling agent's own buyers (a
// buyer belonging to another agent returns 404) and is agent-only: an
// admin token gets a 403. Collection routes have NO trailing slash.

export async function createBuyer(payload) {
  // AgentBuyers.jsx — register form
  // payload: { name, phone, cnic, email, credit_limit, billing_address, shipping_address }
  // only `name` is required. phone max 13 chars, cnic max 15, addresses max 150.
  // agent_id is never sent. The buyer's ledger account is created
  // automatically (opening balance 0).
  return requestSafe(api.post("/api/buyers", payload));
}

export async function listBuyers({ skip = 0, limit = 100 } = {}) {
  // AgentBuyers.jsx, the buyer picker in AgentCreateSale.jsx, AgentLedger.jsx
  // Each row: { buyer_id, agent_id, name, phone, cnic, email, active_status,
  //             credit_limit, billing_address, shipping_address,
  //             created_at, updated_at }
  // Outstanding balance is NOT included — get it from the ledger
  // (getBuyerAccount in account.js).
  return requestSafe(api.get("/api/buyers", { params: { skip, limit } }));
}

export async function getBuyer(buyerId) {
  return requestSafe(api.get(`/api/buyers/${buyerId}`));
}

export async function updateBuyer(buyerId, payload) {
  // payload: { name, phone, cnic, email, credit_limit, billing_address,
  //            shipping_address, active_status } — all optional
  return requestSafe(api.patch(`/api/buyers/${buyerId}`, payload));
}

export async function setBuyerActive(buyerId, active) {
  // buyers are deactivated, never deleted — sales and ledger history stay intact
  return updateBuyer(buyerId, { active_status: Boolean(active) });
}
