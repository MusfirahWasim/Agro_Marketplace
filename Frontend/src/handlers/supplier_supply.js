import api from "../api/api";
import { requestSafe } from "../api/request";

// Stock a supplier has handed in, recorded by the agent. Replaces V1's
// supplies handler: item name/category/unit are no longer typed per supply
// — they live on the shared product (pick a product_id from product.js).
//
// Routes are nested under the supplier: /api/suppliers/{supplierId}/supplies
// (no trailing slash). The backend first checks the supplier belongs to the
// calling agent (404 otherwise). Agent-only.

export async function createSupply(supplierId, payload) {
  // AgentSuppliers.jsx / AgentConsignmentIntake.jsx intake step
  // payload: { product_id, quantity_available, cost_per_unit, description }
  // quantity_available >= 0, up to 3 decimals; cost_per_unit > 0
  return requestSafe(api.post(`/api/suppliers/${supplierId}/supplies`, payload));
}

export async function listSupplies(supplierId) {
  // a supplier's intake history. Each row: { supplier_supply_id, supplier_id,
  // product_id, quantity_available, cost_per_unit, description,
  // status ("available" | "depleted" | "cancelled"), created_at, updated_at,
  // product_name, category, unit, supplier_name }
  return requestSafe(api.get(`/api/suppliers/${supplierId}/supplies`));
}

export async function getSupply(supplierId, supplyId) {
  return requestSafe(api.get(`/api/suppliers/${supplierId}/supplies/${supplyId}`));
}

export async function updateSupply(supplierId, supplyId, payload) {
  // payload: { quantity_available, cost_per_unit, description, status } — all optional
  return requestSafe(
    api.patch(`/api/suppliers/${supplierId}/supplies/${supplyId}`, payload)
  );
}
