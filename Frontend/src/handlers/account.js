import api from "../api/api";
import { request } from "../api/request";

// Ledger access (V2). An account is one header row per buyer / supplier /
// agent; its balance is derived (opening balance + transactions), and the
// activity lives in transactions. Agent-only — admin gets a 403 here.

export async function getMyAccount() {
  // AgentDashboard.jsx — the agent's own commission-earnings account
  // { account_id, owner_type: "agent", opening_balance, current_balance, ... }
  return request(api.get("/api/accounts/me"));
}

export async function getBuyerAccount(buyerId) {
  // AgentLedger.jsx — 404 if the buyer isn't this agent's.
  // account_id here is what createPayment needs.
  return request(api.get(`/api/accounts/buyer/${buyerId}`));
}

export async function getSupplierAccount(supplierId) {
  return request(api.get(`/api/accounts/supplier/${supplierId}`));
}

export async function getAccountTransactions(accountId) {
  // AgentLedger.jsx statement — rows come with running_balance attached
  // Each row: { transaction_id, account_id, transaction_type, description,
  //   debit_amount, credit_amount, reference_type, reference_id,
  //   transaction_date, created_by, running_balance, owner_name, owner_type,
  //   created_by_name }
  return request(api.get(`/api/accounts/${accountId}/transactions`));
}
