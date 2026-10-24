import api from "../api/api";
import { requestSafe } from "../api/request";

// Suppliers are registered and managed BY the commission agent — they
// don't log in. Every endpoint is scoped to the calling agent's own
// suppliers (a supplier belonging to another agent returns 404), and is
// agent-only: an admin token gets a 403.
//
// Collection routes have NO trailing slash ("/api/suppliers").
// A supplier's stock lives under /api/suppliers/{id}/supplies — that
// belongs in its own handler file (supplier_supply.js), not here.

export async function createSupplier(payload) {
  // AgentSuppliers.jsx — register form
  // payload: { name, phone, cnic, email, credit_limit, billing_address, shipping_address }
  // only `name` is required. phone max 13 chars, cnic max 15, addresses max 150.
  // agent_id is never sent — it comes from the logged-in agent.
  // The supplier's ledger account is created automatically (opening balance 0).
  return requestSafe(api.post("/api/suppliers", payload));
}

export async function listSuppliers({ skip = 0, limit = 100 } = {}) {
  // AgentSuppliers.jsx, the supplier picker in consignment intake,
  // AgentLedger.jsx.
  // Each row: { supplier_id, agent_id, name, phone, cnic, email,
  //             active_status, credit_limit, billing_address,
  //             shipping_address, created_at, updated_at }
  // NOT included: payable balance and open-consignment count (the mock UI
  // shows both) — balance comes from the ledger (accounts handler),
  // consignment counts from listConsignments.
  return requestSafe(api.get("/api/suppliers", { params: { skip, limit } }));
}

export async function getSupplier(supplierId) {
  return requestSafe(api.get(`/api/suppliers/${supplierId}`));
}

export async function updateSupplier(supplierId, payload) {
  // payload: { name, phone, cnic, email, credit_limit, billing_address,
  //            shipping_address, active_status } — all optional
  return requestSafe(api.patch(`/api/suppliers/${supplierId}`, payload));
}

export async function setSupplierActive(supplierId, active) {
  // suppliers are deactivated, never deleted — their consignments and
  // ledger history must stay intact
  return updateSupplier(supplierId, { active_status: Boolean(active) });
}
