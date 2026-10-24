import api from "../api/api";
import { request } from "../api/request";

// Receipts are read-only from the frontend. The backend generates exactly
// one per payment, inside the same transaction as the payment and its
// ledger postings (receipt_number format: RCPT-000123) — there is no
// create/update/delete endpoint, so none is exposed here.
// Agent-only; an admin token gets a 403.

export async function listReceipts() {
  // AgentReceipts.jsx — every receipt for a payment this agent recorded.
  // Not paginated.
  // Each row: { receipt_id, receipt_number, payment_id, amount,
  //             description, issued_at, created_by,
  //             owner_name, owner_type, agent_name }
  // owner_type is "buyer" | "supplier" — use it for the in/out direction
  // (buyer = money received, supplier = money paid out).
  // NOT included: payment method and balance-after (the mock UI shows
  // both). Method is on the payment (listPayments, join on payment_id);
  // balance-after would come from the account's transactions.
  return request(api.get("/api/receipts"));
}

export async function getReceipt(receiptId) {
  // Backend does not yet verify the receipt belongs to the caller's
  // own payments — see the comment in routers/receipt.py.
  return request(api.get(`/api/receipts/${receiptId}`));
}

export async function getReceiptByPayment(paymentId) {
  // AgentPayments.jsx — jump from a payment row to its receipt.
  // PaymentRead already carries receipt_number, so this is only needed
  // when the full receipt is wanted (e.g. to print it).
  return request(api.get(`/api/receipts/by-payment/${paymentId}`));
}
