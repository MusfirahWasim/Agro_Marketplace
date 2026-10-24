import api from "../api/api";
import { requestSafe } from "../api/request";

// V2: an agent takes a supplier's stock (a supplier_supply) on consignment.
// Agent-only. Collection route has NO trailing slash.

export async function createConsignment(payload) {
  // AgentConsignmentIntake.jsx
  // payload: { supplier_supply_id, quantity_consigned, selling_price_per_unit,
  //            commission_rate, payment_term }
  // payment_term: "cash" | "credit" (default "credit")
  // commission_rate is optional (> 0, < 100) — omit to use the agent's own
  // default rate. supplier_id is derived server-side; quantity_consigned
  // can't exceed the supply's quantity_available (which is then decremented).
  // Also posts a 'purchase' credit to the supplier's ledger account.
  return requestSafe(api.post("/api/consignments", payload));
}

export async function listConsignments() {
  // AgentInventory.jsx — everything this agent manages. Each row includes
  // quantity_sold, derived quantity_remaining, product_name, unit, supplier_name.
  return requestSafe(api.get("/api/consignments"));
}

export async function listAvailableConsignments() {
  // AgentCreateSale.jsx picker — confirmed consignments with stock left
  return requestSafe(api.get("/api/consignments/available"));
}

export async function getConsignment(consignmentId) {
  return requestSafe(api.get(`/api/consignments/${consignmentId}`));
}

export async function updateConsignmentStatus(consignmentId, status) {
  // status: "pending" | "confirmed" | "completed" | "cancelled"
  // Only pending -> confirmed/cancelled and confirmed -> completed/cancelled
  // are valid; ownership is enforced server-side (403 if not yours).
  return requestSafe(
    api.patch(`/api/consignments/${consignmentId}/status`, { status })
  );
}
