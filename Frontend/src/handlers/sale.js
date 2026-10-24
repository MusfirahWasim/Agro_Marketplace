import api from "../api/api";
import { requestSafe } from "../api/request";

// Replaces V1's order.js. The AGENT creates a sale on behalf of a buyer; a
// sale is a header plus one or more line items, each drawing from its own
// consignment. Agent-only — an admin token gets a 403 (admin pages need
// their own read endpoint, see AdminSalesOverview).

export async function createSale(payload) {
  // AgentCreateSale.jsx
  // payload: { buyer_id, payment_term, items: [{ consignment_id, quantity }] }
  // payment_term: "cash" | "credit" | "partial"; items needs at least one line
  // rate, subtotal, commission and total are computed server-side — never send them.
  // Fails if a line's quantity exceeds that consignment's quantity_remaining.
  // Also posts a 'sale' debit to the buyer's ledger account.
  return requestSafe(api.post("/api/sales", payload));
}

export async function listSales({ buyerId } = {}) {
  // AgentSales view; pass buyerId for one buyer's history (AgentLedger.jsx).
  // Each row: { sale_id, agent_id, buyer_id, sale_date, payment_term,
  //   subtotal, commission_amount, total_amount,
  //   payment_status ("unpaid"|"partial"|"paid"), status, delivery_date,
  //   buyer_name, agent_name, items: [{ sale_item_id, consignment_id,
  //   quantity, rate_per_unit, total_amount, product_name, unit,
  //   supplier_name, commission_amount }] }
  // Not paginated; no date/status filters on the backend.
  return requestSafe(
    api.get("/api/sales", { params: { buyer_id: buyerId } })
  );
}

export async function getSale(saleId) {
  return requestSafe(api.get(`/api/sales/${saleId}`));
}

export async function updateSaleStatus(saleId, status) {
  // status: "pending" | "confirmed" | "completed" | "cancelled"
  // Moving to "completed" is what creates the per-item commissions.
  return requestSafe(api.patch(`/api/sales/${saleId}/status`, { status }));
}
