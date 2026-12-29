import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  BookOpen,
  User,
  Sprout,
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  Loader2,
  X,
  Wallet,
  Filter,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { listBuyers } from "../handlers/buyer";
import { listSuppliers } from "../handlers/supplier";
import {
  getBuyerAccount,
  getSupplierAccount,
  getMyAccount,
  getAccountTransactions,
} from "../handlers/account";
import { createPayment } from "../handlers/payment";
import { getStoredUser } from "../handlers/auth";

/**
 * AgentLedger.jsx
 * Agent — per-buyer / per-supplier statement. Wired to the V2 API.
 *
 * Each buyer and supplier has one ledger account; a statement is that
 * account's transactions (sales, payments, consignments) with a running
 * balance computed by the backend. Flow: pick a party -> look up its account
 * (getBuyerAccount / getSupplierAccount) -> getAccountTransactions(account_id).
 * Statements are fetched on demand and kept, so switching back is instant.
 *
 * SIGNS: the backend stores a buyer's balance positive when they owe the agent,
 * and a supplier's balance NEGATIVE when the agent owes them. The page shows
 * the amount OUTSTANDING on that party's side as a positive number, so a
 * supplier's balances are flipped. A negative result means overpaid: a buyer's
 * advance credit, or a supplier paid more than owed.
 *
 * Replaces V1's SupplierReports.jsx: in V2 the agent needs the full statement
 * for either side of the ledger.
 */

function currency(n) {
  return `PKR ${Number(n).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// API transaction -> a statement row. Decimals arrive as strings. The backend's
// buyer account balance is receivable-style; supplier and agent balances are
// payable-style. Normalize both so debits increase and credits reduce the
// outstanding balance shown in the report.
function toStatementRow(t, accountType) {
  const isBuyer = accountType === "buyer";
  const running = Number(t.running_balance);
  const debit = Number(t.debit_amount);
  const credit = Number(t.credit_amount);
  return {
    id: t.transaction_id,
    date: String(t.transaction_date).slice(0, 10),
    type: t.transaction_type,
    desc: t.description,
    debit: isBuyer ? debit : credit,
    credit: isBuyer ? credit : debit,
    running_balance: isBuyer ? running : 0 - running,
    reference:
      t.reference_type && t.reference_id != null
        ? `${t.reference_type} #${t.reference_id}`
        : "—",
  };
}

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : "—";
}

function makeOpeningEntry(openingBalance, date) {
  return {
    id: "—",
    date,
    type: "Opening balance",
    desc: "Balance brought forward",
    reference: "—",
    debit: Math.max(openingBalance, 0),
    credit: Math.max(-openingBalance, 0),
    running_balance: openingBalance,
  };
}

async function createStatementPdf({ party, statement, period, generatedDate, totals, entries }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(30, 70, 32);
  doc.text("Account Statement", margin, 17);

  autoTable(doc, {
    startY: 22,
    margin: { left: margin, right: margin },
    head: [[
      "Account Holder",
      "Account Type",
      "Account ID",
      "Reporting Period",
      "Generated Date",
    ]],
    body: [[party.name, party.type, String(statement.account.account_id), period, generatedDate]],
    theme: "grid",
    headStyles: { fillColor: [238, 241, 230], textColor: [55, 65, 55], fontStyle: "bold" },
    styles: { font: "helvetica", fontSize: 8, cellPadding: 3, overflow: "linebreak", valign: "middle" },
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 5,
    margin: { left: margin, right: margin },
    head: [[
      "Opening Balance",
      "Total Debits",
      "Total Credits",
      "Closing Balance",
      "Total Transactions",
    ]],
    body: [[
      currency(totals.opening),
      currency(totals.debit),
      currency(totals.credit),
      currency(totals.balance),
      String(totals.count),
    ]],
    theme: "grid",
    headStyles: { fillColor: [30, 70, 32], textColor: 255, fontStyle: "bold" },
    styles: { font: "helvetica", fontSize: 9, cellPadding: 3, halign: "center" },
  });

  const tableStart = doc.lastAutoTable.finalY + 11;
  doc.setFontSize(8);
  doc.setTextColor(75, 82, 70);
  doc.text("Debits increase the outstanding balance. Credits decrease it.", margin, tableStart - 4);

  autoTable(doc, {
    startY: tableStart,
    margin: { top: 14, bottom: 13, left: margin, right: margin },
    head: [[
      "Transaction ID",
      "Date",
      "Type",
      "Description",
      "Reference",
      "Debit",
      "Credit",
      "Running Balance",
    ]],
    body: entries.map((entry) => [
      String(entry.id),
      entry.date,
      entry.type,
      entry.desc,
      entry.reference,
      entry.debit ? currency(entry.debit) : "—",
      entry.credit ? currency(entry.credit) : "—",
      currency(entry.running_balance),
    ]),
    showHead: "everyPage",
    theme: "grid",
    headStyles: { fillColor: [30, 70, 32], textColor: 255, fontStyle: "bold" },
    styles: { font: "helvetica", fontSize: 7, cellPadding: 2, overflow: "linebreak", valign: "middle" },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 22 },
      2: { cellWidth: 24 },
      3: { cellWidth: "auto" },
      4: { cellWidth: 27 },
      5: { cellWidth: 28, halign: "right", textColor: [157, 87, 22] },
      6: { cellWidth: 28, halign: "right", textColor: [47, 107, 52] },
      7: { cellWidth: 31, halign: "right" },
    },
    didParseCell(data) {
      if (data.section === "body" && data.row.index === 0) {
        data.cell.styles.fillColor = [239, 242, 233];
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(110, 117, 104);
    doc.text(`Generated ${generatedDate}`, margin, doc.internal.pageSize.getHeight() - 6);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, doc.internal.pageSize.getHeight() - 6, {
      align: "right",
    });
  }

  const safeName = party.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  doc.save(`account-statement-${party.type}-${safeName || party.id}-${generatedDate}.pdf`);
}

function StatCard({ icon: Icon, label, value, sub, tone = "green" }) {
  const toneMap = {
    green: "cw-bg-1e4620 text-white",
    gold: "cw-bg-f0b84c cw-text-3a2a06",
    light: "bg-white cw-text-1e4620 cw-ring-1e4620-10",
  };
  return (
    <div className={`min-w-0 rounded-2xl p-4 shadow-sm sm:p-5 ${toneMap[tone]}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide opacity-80">
          {label}
        </span>
        <Icon className="h-4 w-4 opacity-80" strokeWidth={2} />
      </div>
      <div className="mt-3 break-words font-serif text-xl leading-tight tabular-nums sm:text-2xl">{value}</div>
      {sub && <div className="mt-1 text-xs opacity-70">{sub}</div>}
    </div>
  );
}

export default function AgentLedger() {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [roleFilters, setRoleFilters] = useState(["buyer", "supplier", "agent"]);
  const [roleFilterOpen, setRoleFilterOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedId, setSelectedId] = useState(location.state?.partyId ?? null);
  const [parties, setParties] = useState([]);
  const [partiesLoading, setPartiesLoading] = useState(true);
  const [partiesError, setPartiesError] = useState(null);
  // party id -> { rows } | { error }, filled on demand
  const [statements, setStatements] = useState({});
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "cash", reference: "" });
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [paymentNotice, setPaymentNotice] = useState(null);
  const [pdfError, setPdfError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadParties() {
      const [buyersRes, suppliersRes, agentAccountRes] = await Promise.all([
        listBuyers({ limit: 500 }),
        listSuppliers({ limit: 500 }),
        getMyAccount(),
      ]);
      if (cancelled) return;
      // inactive parties stay listed — a deactivated supplier can still be owed money
      setParties([
        ...(agentAccountRes.data
          ? [{
              id: "A-me",
              key: "me",
              type: "agent",
              name: getStoredUser()?.name || "My agent account",
            }]
          : []),
        ...(buyersRes.data ?? []).map((b) => ({
          id: `B-${b.buyer_id}`, key: b.buyer_id, type: "buyer", name: b.name,
        })),
        ...(suppliersRes.data ?? []).map((s) => ({
          id: `S-${s.supplier_id}`, key: s.supplier_id, type: "supplier", name: s.name,
        })),
      ]);
      const problems = [buyersRes.error, suppliersRes.error, agentAccountRes.error].filter(Boolean);
      setPartiesError(problems.length ? problems.join(" · ") : null);
      setPartiesLoading(false);
    }
    loadParties();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (location.state?.partyId) setSelectedId(location.state.partyId);
  }, [location.state?.partyId]);

  const filteredParties = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return parties.filter(
      (p) => roleFilters.includes(p.type) && p.name.toLowerCase().includes(q)
    );
  }, [parties, query, roleFilters]);

  const selectedParty = parties.find((p) => p.id === selectedId);
  const isBuyer = selectedParty?.type === "buyer";

  const refreshStatement = useCallback(async (party) => {
    const accountRes =
      party.type === "agent"
        ? await getMyAccount()
        : party.type === "buyer"
          ? await getBuyerAccount(party.key)
          : await getSupplierAccount(party.key);
    if (accountRes.error) {
      const result = { error: accountRes.error };
      setStatements((prev) => ({ ...prev, [party.id]: result }));
      return result;
    }

    const txRes = await getAccountTransactions(accountRes.data.account_id);
    const result = txRes.error
      ? { error: txRes.error }
      : {
          account: accountRes.data,
          rows: txRes.data.map((t) => toStatementRow(t, party.type)),
        };
    setStatements((prev) => ({ ...prev, [party.id]: result }));
    return result;
  }, []);

  useEffect(() => {
    if (!selectedParty || statements[selectedParty.id]) return;
    const party = selectedParty;
    refreshStatement(party);
  }, [selectedParty, statements, refreshStatement]);

  const statement = selectedParty ? statements[selectedParty.id] : null;
  const stmtLoading = Boolean(selectedParty) && !statement;
  const stmtError = statement?.error ?? null;
  const rows = useMemo(() => statement?.rows ?? [], [statement]);

  const totals = useMemo(() => {
    const debit = rows.reduce((s, r) => s + r.debit, 0);
    const credit = rows.reduce((s, r) => s + r.credit, 0);
    const rawBalance = Number(statement?.account?.current_balance ?? 0);
    const rawOpening = Number(statement?.account?.opening_balance ?? 0);
    const opening = isBuyer ? rawOpening : -rawOpening;
    const balance = rows.length
      ? rows[rows.length - 1].running_balance
      : isBuyer ? rawBalance : -rawBalance;
    return { opening, debit, credit, balance, count: rows.length };
  }, [rows, statement, isBuyer]);

  const today = new Date();
  const generatedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const periodStart = dateOnly(statement?.account?.created_at);
  const reportingPeriod = `${periodStart} to ${generatedDate}`;
  const entries = useMemo(() => {
    if (!statement?.account) return rows;
    return [makeOpeningEntry(totals.opening, periodStart), ...rows];
  }, [periodStart, rows, statement, totals.opening]);

  useEffect(() => {
    if (
      location.state?.action !== "payment" ||
      !selectedParty ||
      !statement?.account ||
      selectedParty.type === "agent"
    ) {
      return;
    }
    const balance = Number(statement.account.current_balance ?? 0);
    setPaymentForm({
      amount: balance ? String(Math.abs(balance)) : "",
      method: "cash",
      reference: "",
    });
    setPaymentError(null);
    setPaymentNotice(null);
    setPaymentOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate, selectedParty, statement]);

  function openPaymentForm() {
    if (!statement?.account || selectedParty?.type === "agent") return;
    const balance = Number(statement.account.current_balance ?? 0);
    setPaymentForm({
      amount: balance ? String(Math.abs(balance)) : "",
      method: "cash",
      reference: "",
    });
    setPaymentError(null);
    setPaymentNotice(null);
    setPaymentOpen(true);
  }

  async function submitPayment(event) {
    event.preventDefault();
    const amount = Number(paymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !statement?.account) {
      setPaymentError("Enter an amount greater than zero.");
      return;
    }

    setPaymentSubmitting(true);
    setPaymentError(null);
    const { data, error } = await createPayment({
      account_id: statement.account.account_id,
      amount_paid: amount,
      payment_method: paymentForm.method,
      transaction_reference: paymentForm.reference.trim() || undefined,
    });
    setPaymentSubmitting(false);
    if (error) {
      setPaymentError(error);
      return;
    }

    setPaymentOpen(false);
    setPaymentNotice(`Payment recorded. Receipt ${data.receipt_number} generated.`);
    setPaymentForm({ amount: "", method: "cash", reference: "" });
    const refreshed = await refreshStatement(selectedParty);
    if (refreshed.error) setPaymentError(`Payment saved, but the ledger refresh failed: ${refreshed.error}`);
  }

  async function handleDownloadPdf() {
    if (!selectedParty || !statement?.account) return;
    setPdfError(null);
    try {
      await createStatementPdf({
        party: selectedParty,
        statement,
        period: reportingPeriod,
        generatedDate,
        totals,
        entries,
      });
    } catch (error) {
      setPdfError(`Couldn't generate the PDF: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return (
    <div className="min-h-full cw-bg-faf8f3 pb-16">
      <style>{`.foc-border:focus{border-color:#2f6b34;}
.foc-ring:focus{box-shadow:inset 0 0 0 1px rgba(47,107,52,0.35);}
.cw-bg-1e4620-10{background-color:rgba(30,70,32,0.1);}
.cw-bg-1e4620-30{background-color:rgba(30,70,32,0.3);}
.cw-bg-1e4620-40{background-color:rgba(30,70,32,0.4);}
.cw-bg-1e4620{background-color:#1e4620;}
.cw-bg-2f6b34-10{background-color:rgba(47,107,52,0.1);}
.cw-bg-eef1e6{background-color:#eef1e6;}
.cw-bg-f0b84c-15{background-color:rgba(240,184,76,0.15);}
.cw-bg-f0b84c{background-color:#f0b84c;}
.cw-bg-f6f5ee{background-color:#f6f5ee;}
.cw-bg-faf8f3{background-color:#faf8f3;}
.cw-border-1e4620-10{border-color:rgba(30,70,32,0.1);}
.cw-border-1e4620-15{border-color:rgba(30,70,32,0.15);}
.cw-border-1e4620-6{border-color:rgba(30,70,32,0.06);}
.cw-border-1e4620-8{border-color:rgba(30,70,32,0.08);}
.cw-border-2f6b34{border-color:#2f6b34;}
.cw-hoverbg-eef1e6:hover{background-color:#eef1e6;}
.cw-hoverbg-faf8f3:hover{background-color:#faf8f3;}
.cw-placeholdertext-a3ac9e::placeholder{color:#a3ac9e;}
.cw-ring-1e4620-10{box-shadow:inset 0 0 0 1px rgba(30,70,32,0.1);}
.cw-ring-1e4620-15{box-shadow:inset 0 0 0 1px rgba(30,70,32,0.15);}
.cw-ring-1e4620-20{box-shadow:inset 0 0 0 1px rgba(30,70,32,0.2);}
.cw-ring-1e4620-8{box-shadow:inset 0 0 0 1px rgba(30,70,32,0.08);}
.cw-ring-2f6b34-20{box-shadow:inset 0 0 0 1px rgba(47,107,52,0.2);}
.cw-ring-2f6b34-25{box-shadow:inset 0 0 0 1px rgba(47,107,52,0.25);}
.cw-ring-f0b84c-40{box-shadow:inset 0 0 0 1px rgba(240,184,76,0.4);}
.cw-text-1e4620{color:#1e4620;}
.cw-text-2f6b34{color:#2f6b34;}
.cw-text-3a2a06{color:#3a2a06;}
.cw-text-3d4a3a{color:#3d4a3a;}
.cw-text-5c6b57{color:#5c6b57;}
.cw-text-8a5a10{color:#8a5a10;}
.cw-text-8a9a86{color:#8a9a86;}
.cw-text-f0b84c{color:#f0b84c;}`}</style>
      <div className="border-b cw-border-1e4620-10 bg-white px-6 py-6 sm:px-8">
        <span className="text-xs font-medium uppercase tracking-widest cw-text-2f6b34">
          Agent · Ledger
        </span>
        <h1 className="font-serif text-2xl cw-text-1e4620 sm:text-3xl">
          Account Statement
        </h1>
        <p className="mt-1 max-w-xl text-sm cw-text-5c6b57">
          Choose your account, a buyer, or a supplier to see its transactions
          and current balance.
        </p>
      </div>

      {(partiesError || partiesLoading) && (
        <div className="px-6 pt-6 sm:px-8">
          {partiesError && (
            <div className="rounded-2xl px-5 py-3 text-sm" style={{ background: "#faeaea", color: "#b5544a" }}>
              {partiesError}
            </div>
          )}
          {partiesLoading && <p className="text-sm cw-text-5c6b57">Loading buyers and suppliers…</p>}
        </div>
      )}

      <div className="min-w-0 px-6 py-6 sm:px-8">
        <div className="min-w-0">
          <div className="rounded-2xl border bg-white p-5 shadow-sm cw-border-1e4620-10 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="text-xs font-medium uppercase tracking-widest cw-text-2f6b34">
                  Account report
                </span>
                <h2 className="mt-1 font-serif text-2xl cw-text-1e4620">
                  Account Statement
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedParty && selectedParty.type !== "agent" && (
                  <button
                    type="button"
                    onClick={openPaymentForm}
                    disabled={!statement?.account}
                    className="inline-flex items-center gap-2 rounded-full cw-bg-f0b84c px-4 py-2 text-sm font-semibold cw-text-3a2a06 disabled:opacity-50"
                  >
                    {isBuyer ? "Record a payment" : "Settle payment"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={!statement?.account || stmtError}
                  className="inline-flex items-center gap-2 rounded-full cw-bg-1e4620 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Download PDF
                </button>
              </div>
            </div>

            <div className="relative mt-5 max-w-xl">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 cw-text-8a9a86" />
              <input
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setQuery("");
                    setSearchFocused(false);
                    setRoleFilterOpen(false);
                  }
                }}
                placeholder="Type a name to find an account"
                aria-label="Search account holder"
                aria-expanded={searchFocused && Boolean(query.trim())}
                className="w-full rounded-xl border cw-border-1e4620-15 bg-white py-2.5 pl-9 pr-12 text-sm cw-text-1e4620 cw-placeholdertext-a3ac9e foc-border focus:outline-none foc-ring"
              />
              <button
                type="button"
                onClick={() => setRoleFilterOpen((open) => !open)}
                aria-label="Filter accounts by role"
                aria-expanded={roleFilterOpen}
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg cw-text-5c6b57 cw-hoverbg-eef1e6"
              >
                <Filter className="h-4 w-4" />
              </button>

              {roleFilterOpen && (
                <div className="absolute right-0 top-full z-30 mt-2 w-52 rounded-xl border bg-white p-3 shadow-lg cw-border-1e4620-10">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold cw-text-5c6b57">Show account types</p>
                    <button
                      type="button"
                      onClick={() => setRoleFilters(["buyer", "supplier", "agent"])}
                      className="text-xs font-medium cw-text-2f6b34"
                    >
                      All
                    </button>
                  </div>
                  {[
                    ["buyer", "Buyer"],
                    ["supplier", "Supplier"],
                    ["agent", "Agent"],
                  ].map(([role, label]) => (
                    <label key={role} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm capitalize cw-text-3d4a3a cw-hoverbg-faf8f3">
                      <input
                        type="checkbox"
                        checked={roleFilters.includes(role)}
                        onChange={() => setRoleFilters((current) =>
                          current.includes(role)
                            ? current.filter((item) => item !== role)
                            : [...current, role]
                        )}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              )}

              {searchFocused && query.trim() && (
                <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-64 overflow-y-auto rounded-xl border bg-white p-1 shadow-lg cw-border-1e4620-10">
                  {filteredParties.map((party) => (
                    <button
                      key={party.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setSelectedId(party.id);
                        setQuery("");
                        setSearchFocused(false);
                        setRoleFilterOpen(false);
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm cw-text-3d4a3a cw-hoverbg-faf8f3"
                    >
                      {party.type === "buyer" ? (
                        <User className="h-4 w-4 shrink-0 cw-text-2f6b34" />
                      ) : party.type === "supplier" ? (
                        <Sprout className="h-4 w-4 shrink-0 cw-text-2f6b34" />
                      ) : (
                        <Wallet className="h-4 w-4 shrink-0 cw-text-2f6b34" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{party.name}</span>
                      <span className="shrink-0 text-xs capitalize cw-text-8a9a86">{party.type}</span>
                    </button>
                  ))}
                  {!partiesLoading && filteredParties.length === 0 && (
                    <p className="px-3 py-3 text-sm cw-text-8a9a86">No matching accounts.</p>
                  )}
                  {partiesLoading && (
                    <p className="px-3 py-3 text-sm cw-text-8a9a86">Loading accounts…</p>
                  )}
                </div>
              )}
            </div>

            {selectedParty ? (
              <div className="mt-5 grid grid-cols-2 gap-4 border-t cw-border-1e4620-8 pt-4 text-sm sm:grid-cols-3 xl:grid-cols-5">
                {[
                  ["Account holder", selectedParty.name],
                  ["Account type", selectedParty.type],
                  ["Account ID", statement?.account?.account_id ?? "—"],
                  ["Reporting period", reportingPeriod],
                  ["Generated date", generatedDate],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <p className="text-xs cw-text-8a9a86">{label}</p>
                    <p className="mt-1 break-words font-medium capitalize cw-text-1e4620">{value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm cw-text-5c6b57">
                Start typing an account holder’s name to choose a buyer, supplier, or agent.
              </p>
            )}
          </div>

          {selectedParty && (
            <>
          {stmtLoading && <p className="mt-6 text-sm cw-text-5c6b57">Loading statement…</p>}
          {stmtError && (
            <div className="mt-6 rounded-2xl px-5 py-3 text-sm" style={{ background: "#faeaea", color: "#b5544a" }}>
              {stmtError}{" "}
              <button
                type="button"
                onClick={() => refreshStatement(selectedParty)}
                className="font-medium underline"
              >
                Retry
              </button>
            </div>
          )}
          {pdfError && (
            <div className="mt-4 rounded-2xl px-5 py-3 text-sm" style={{ background: "#faeaea", color: "#b5544a" }}>
              {pdfError}
            </div>
          )}
          {paymentNotice && (
            <div className="mt-4 rounded-2xl px-5 py-3 text-sm" style={{ background: "#e8f3e6", color: "#2f6b34" }}>
              {paymentNotice}
            </div>
          )}
          {paymentError && !paymentOpen && (
            <div className="mt-4 rounded-2xl px-5 py-3 text-sm" style={{ background: "#faeaea", color: "#b5544a" }}>
              {paymentError}
            </div>
          )}

          <div className="mt-5 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
            <StatCard icon={Wallet} label="Opening Balance" value={currency(totals.opening)} tone="light" />
            <StatCard icon={ArrowDownCircle} label="Total Debits" value={currency(totals.debit)} tone="gold" />
            <StatCard icon={ArrowUpCircle} label="Total Credits" value={currency(totals.credit)} tone="light" />
            <StatCard icon={Wallet} label="Closing Balance" value={currency(totals.balance)} tone="green" />
            <StatCard icon={BookOpen} label="Total Transactions" value={String(totals.count)} tone="light" />
          </div>

          <div className="mt-4 rounded-xl border px-4 py-3 text-sm cw-border-1e4620-10 cw-bg-f6f5ee cw-text-5c6b57">
            Debits increase the outstanding balance. Credits decrease it.
          </div>

          <div className="mt-5 hidden min-w-0 overflow-hidden rounded-2xl bg-white shadow-sm cw-ring-1e4620-8 2xl:block">
            <table className="w-full table-fixed text-left text-xs">
              <colgroup>
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[11%]" />
                <col className="w-[20%]" />
                <col className="w-[12%]" />
                <col className="w-[11%]" />
                <col className="w-[11%]" />
                <col className="w-[17%]" />
              </colgroup>
              <thead>
                <tr className="border-b cw-border-1e4620-8 cw-bg-f6f5ee text-xs uppercase tracking-wide cw-text-5c6b57">
                  <th className="break-words px-2 py-3 font-medium">Transaction ID</th>
                  <th className="break-words px-2 py-3 font-medium">Date</th>
                  <th className="break-words px-2 py-3 font-medium">Type</th>
                  <th className="break-words px-2 py-3 font-medium">Description</th>
                  <th className="break-words px-2 py-3 font-medium">Reference</th>
                  <th className="break-words px-2 py-3 text-right font-medium">Debit</th>
                  <th className="break-words px-2 py-3 text-right font-medium">Credit</th>
                  <th className="break-words px-2 py-3 text-right font-medium">Running Balance</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((r, index) => (
                  <tr
                    key={index === 0 ? "opening-balance" : r.id}
                    className="border-b cw-border-1e4620-6 last:border-0"
                  >
                    <td className="break-words px-2 py-3 align-top cw-text-3d4a3a">{r.id}</td>
                    <td className="break-words px-2 py-3 align-top cw-text-3d4a3a">{r.date}</td>
                    <td className="break-words px-2 py-3 align-top capitalize cw-text-3d4a3a">{r.type.replace(/_/g, " ")}</td>
                    <td className="break-words px-2 py-3 align-top cw-text-3d4a3a">{r.desc}</td>
                    <td className="break-words px-2 py-3 align-top cw-text-3d4a3a">{r.reference}</td>
                    <td className="break-words px-2 py-3 text-right align-top font-medium cw-text-8a5a10">
                      {r.debit ? currency(r.debit) : "—"}
                    </td>
                    <td className="break-words px-2 py-3 text-right align-top font-medium cw-text-2f6b34">
                      {r.credit ? currency(r.credit) : "—"}
                    </td>
                    <td className="break-words px-2 py-3 text-right align-top font-semibold cw-text-1e4620">
                      {currency(r.running_balance)}
                    </td>
                  </tr>
                ))}
                {!stmtLoading && !stmtError && rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-6 text-center text-sm cw-text-8a9a86">
                      <div className="flex flex-col items-center gap-2 cw-text-8a9a86">
                        <p>No transactions yet. The opening balance is shown above.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 space-y-3 2xl:hidden">
            {entries.map((entry, index) => (
              <article
                key={index === 0 ? "opening-balance" : entry.id}
                className="min-w-0 rounded-2xl border bg-white p-4 shadow-sm cw-border-1e4620-10"
              >
                <div className="flex min-w-0 items-start justify-between gap-3 border-b cw-border-1e4620-8 pb-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold cw-text-1e4620">
                      {entry.type.replace(/_/g, " ")}
                    </p>
                    <p className="mt-1 break-words text-xs cw-text-5c6b57">{entry.desc}</p>
                  </div>
                  <span className="shrink-0 text-right text-xs cw-text-8a9a86">
                    {entry.date}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div className="min-w-0">
                    <dt className="cw-text-8a9a86">Transaction ID</dt>
                    <dd className="mt-1 break-words font-medium cw-text-3d4a3a">{entry.id}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="cw-text-8a9a86">Reference</dt>
                    <dd className="mt-1 break-words font-medium cw-text-3d4a3a">{entry.reference}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="cw-text-8a9a86">Debit</dt>
                    <dd className="mt-1 break-words font-semibold cw-text-8a5a10">
                      {entry.debit ? currency(entry.debit) : "—"}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="cw-text-8a9a86">Credit</dt>
                    <dd className="mt-1 break-words font-semibold cw-text-2f6b34">
                      {entry.credit ? currency(entry.credit) : "—"}
                    </dd>
                  </div>
                  <div className="col-span-2 min-w-0 border-t cw-border-1e4620-8 pt-2">
                    <dt className="cw-text-8a9a86">Running Balance</dt>
                    <dd className="mt-1 break-words font-semibold cw-text-1e4620">
                      {currency(entry.running_balance)}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
            </>
          )}
        </div>
      </div>

      {paymentOpen && selectedParty && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-md overflow-y-auto cw-bg-faf8f3 shadow-2xl">
            <div className="flex items-center justify-between border-b cw-border-1e4620-10 bg-white px-6 py-5">
              <div>
                <span className="text-xs uppercase tracking-widest cw-text-2f6b34">
                  {selectedParty.type === "buyer" ? "Payment received" : "Supplier settlement"}
                </span>
                <h2 className="font-serif text-xl cw-text-1e4620">
                  {selectedParty.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOpen(false)}
                className="rounded-full p-2 cw-text-5c6b57 cw-hoverbg-eef1e6"
                aria-label="Close payment form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitPayment} className="space-y-4 px-6 py-6">
              <label className="block text-sm font-medium cw-text-3d4a3a">
                Amount
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(event) => setPaymentForm((form) => ({ ...form, amount: event.target.value }))}
                  className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm"
                />
              </label>
              <label className="block text-sm font-medium cw-text-3d4a3a">
                Payment method
                <select
                  value={paymentForm.method}
                  onChange={(event) => setPaymentForm((form) => ({ ...form, method: event.target.value }))}
                  className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="block text-sm font-medium cw-text-3d4a3a">
                Reference (optional)
                <input
                  maxLength={100}
                  value={paymentForm.reference}
                  onChange={(event) => setPaymentForm((form) => ({ ...form, reference: event.target.value }))}
                  className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm"
                />
              </label>
              {paymentError && (
                <div className="rounded-lg px-3 py-2 text-sm" style={{ background: "#faeaea", color: "#b5544a" }}>
                  {paymentError}
                </div>
              )}
              <button
                type="submit"
                disabled={paymentSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-full cw-bg-f0b84c px-5 py-2.5 text-sm font-semibold cw-text-3a2a06 disabled:opacity-50"
              >
                {paymentSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {paymentSubmitting ? "Saving…" : selectedParty.type === "buyer" ? "Record payment" : "Confirm settlement"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
