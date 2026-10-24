import api from "../api/api";
import { requestSafe } from "../api/request";

// V2 payments hang off ONE ledger account (account_id), not a payer/payee
// pair. Direction is implied by the account's owner: a buyer's account =
// money received from the buyer (allocated oldest-sale-first), a supplier's
// account = money paid out to the supplier. A receipt is always created in
// the same transaction. Agent-only.

export async function createPayment(payload) {
  // AgentPayments.jsx / AgentSettlements.jsx
  // payload: { account_id, amount_paid, payment_method, transaction_reference,
  //            notes, payment_date }
  // payment_method: "cash" | "bank_transfer" | "card" | "other" (default "cash")
  // amount_paid > 0; the rest optional; payment_date defaults to now.
  // account_id comes from getBuyerAccount / getSupplierAccount (account.js).
  // agent_id / created_by are never sent. Response includes receipt_number.
  return requestSafe(api.post("/api/payments", payload));
}

export async function listPayments() {
  // every payment this agent has recorded
  // Each row: { payment_id, account_id, agent_id, amount_paid, payment_method,
  //   transaction_reference, payment_date, notes, created_by,
  //   owner_name, owner_type ("buyer"|"supplier"), agent_name, receipt_number }
  return requestSafe(api.get("/api/payments"));
}

export async function listPaymentsForAccount(accountId) {
  // AgentLedger.jsx — one account's payment history
  return requestSafe(api.get(`/api/payments/account/${accountId}`));
}

export async function getPayment(paymentId) {
  return requestSafe(api.get(`/api/payments/${paymentId}`));
}
