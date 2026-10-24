import api from "../api/api";
import { request } from "../api/request";

// Read-only. Commissions are created by the backend per sale item when a
// sale is completed; there is no mark-paid endpoint (payout_status is
// derived from the ledger). Agent-only — admin gets a 403.

export async function listCommissions() {
  // AgentCommissions.jsx — this agent's own commissions
  // Each row: { commission_id, sale_item_id, agent_id, commission_rate,
  //   commission_amount, created_at, payout_status ("pending"|"paid"|"reversed"),
  //   product_name, sale_id, buyer_name }
  return request(api.get("/api/commissions"));
}

export async function getCommission(commissionId) {
  return request(api.get(`/api/commissions/${commissionId}`));
}
