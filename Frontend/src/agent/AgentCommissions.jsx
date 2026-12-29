import { useEffect, useMemo, useState } from "react";
import {
  Percent,
  Wallet,
  TrendingUp,
  Clock,
  ChevronDown,
  Search,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { localizeTrader, formatAgentCurrency } from "./agentLocale";
import { listCommissions } from "../handlers/commission";
import { listSales } from "../handlers/sale";

/**
 * AgentCommissions.jsx
 * Commission Agent — commission earned on completed sales. Wired to the V2 API.
 * Fully localized: renders in English or Urdu (including trader names, dates,
 * currency, and status labels) via LanguageContext.
 *
 * Data: GET /api/commissions (commission.js), joined with GET /api/sales so each
 * row can show the sale amount and consignment — those live on the sale line the
 * commission came from, not on the commission itself.
 *
 * NO MANUAL PAYOUT: the backend posts a commission to the agent's own account
 * at the moment a sale is completed (the agent already holds the buyer's
 * money), so there is no "mark paid" step and these rows are read-only.
 * payout_status is derived from the ledger and will normally read "paid".
 * A commission row only exists once its sale is COMPLETED.
 *
 * STYLING: matches LoginPage.jsx's tokens (same COLORS object and the
 * .font-display / .font-body / .font-urdu class convention).
 */

const COLORS = {
  forest: "#1e4620",
  forestDark: "#122b15",
  leaf: "#4d8b3d",
  gold: "#f0b84c",
  goldDark: "#d99e2f",
  cream: "#faf8f2",
  greige: "#eef0e9",
  ink: "#17231a",
  border: "#d9ddce", // LoginPage's input border — reused for cards too; no separate card-border token exists yet
  muted: "#6b7568", // LoginPage's subtitle/help text
  iconMuted: "#909685", // LoginPage's icon/placeholder color
  label: "#4a5240",
  errorBg: "#faeaea",
  errorText: "#b5544a",
};

// API commission (+ the sale line it came from) -> the shape this page renders.
// Decimals arrive as strings, hence Number().
function normalizeCommission(raw, item) {
  return {
    id: raw.commission_id,
    orderId: raw.sale_id,
    consignedId: item?.consignment_id ?? null,
    buyerName: raw.buyer_name ?? null,
    saleAmount: item ? Number(item.total_amount) : null,
    rate: Number(raw.commission_rate),
    commissionAmount: Number(raw.commission_amount),
    payoutStatus: raw.payout_status, // "pending" | "paid" | "reversed"
    date: raw.created_at ?? null,
  };
}

function StatusBadge({ meta }) {
  if (!meta) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ background: meta.bg, color: meta.text }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.dot }} />
      {meta.label}
    </span>
  );
}

function StatCard({ icon: Icon, label, value, iconBg, iconColor, isUr }) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm" style={{ borderColor: COLORS.border }}>
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-full"
        style={{ background: iconBg }}
      >
        <Icon size={20} color={iconColor} strokeWidth={2} />
      </div>
      <div className={`text-2xl ${isUr ? "font-urdu" : "font-display"}`} style={{ color: COLORS.ink }}>
        {value}
      </div>
      <div className="mt-1 text-sm" style={{ color: COLORS.muted }}>
        {label}
      </div>
    </div>
  );
}

export default function AgentCommissions() {
  const { language, t } = useLanguage();
  const isUr = language === "ur";
  const trader = (name) => localizeTrader(name, language);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [commissions, setCommissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  async function fetchCommissions() {
    setLoading(true);
    setLoadError(null);
    const [commRes, salesRes] = await Promise.all([listCommissions(), listSales()]);
    if (commRes.error) {
      setLoadError(commRes.error);
      setCommissions([]);
    } else {
      // sale amount + consignment live on the sale line the commission came from
      const lines = {};
      for (const sale of salesRes.data ?? []) {
        for (const it of sale.items ?? []) lines[it.sale_item_id] = it;
      }
      setCommissions(
        [...(commRes.data ?? [])]
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .map((c) => normalizeCommission(c, lines[c.sale_item_id]))
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchCommissions();
  }, []);

  const STATUS_META = {
    paid: { label: t("agent.common.status.paid"), dot: COLORS.leaf, text: "#3f6b32", bg: "#e2ecd9" },
    pending: { label: t("agent.common.status.pending"), dot: COLORS.gold, text: "#8a6413", bg: "#f5e6c5" },
    reversed: { label: t("agent.common.status.reversed"), dot: COLORS.errorText, text: COLORS.errorText, bg: COLORS.errorBg },
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return commissions.filter((r) => {
      const buyerLabel = r.buyerName ? trader(r.buyerName) : "";
      const matchesQuery =
        !q ||
        buyerLabel.toLowerCase().includes(q) ||
        String(r.orderId).includes(q) ||
        String(r.consignedId).includes(q);
      const matchesStatus = statusFilter === "all" || r.payoutStatus === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [commissions, query, statusFilter, language]);

  const totals = useMemo(() => {
    const earned = commissions.reduce((s, r) => s + (r.commissionAmount ?? 0), 0);
    const paid = commissions
      .filter((r) => r.payoutStatus === "paid")
      .reduce((s, r) => s + (r.commissionAmount ?? 0), 0);
    const pending = commissions
      .filter((r) => r.payoutStatus === "pending")
      .reduce((s, r) => s + (r.commissionAmount ?? 0), 0);
    const avgRate = commissions.length
      ? commissions.reduce((s, r) => s + (r.rate ?? 0), 0) / commissions.length
      : 0;
    return { earned, paid, pending, avgRate };
  }, [commissions]);

  // "this month" card: only commissions created since the 1st
  const [monthStart] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const month = useMemo(() => {
    const rows = commissions.filter((r) => r.date && new Date(r.date) >= monthStart);
    const earned = rows.reduce((sum, r) => sum + r.commissionAmount, 0);
    const avgRate = rows.length ? rows.reduce((sum, r) => sum + r.rate, 0) / rows.length : 0;
    return { count: rows.length, earned, avgRate };
  }, [commissions, monthStart]);

  const pendingItems = commissions.filter((r) => r.payoutStatus === "pending");
  const pendingPreview = pendingItems.slice(0, 4);

  const thStyle = { color: COLORS.muted };
  const headingClass = `${isUr ? "font-urdu" : "font-display"}`;

  return (
    <div
      dir={isUr ? "rtl" : "ltr"}
      className="min-h-screen p-6 font-body"
      style={{ backgroundColor: COLORS.cream }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600&family=Noto+Nastaliq+Urdu:wght@500;700&display=swap');
        .font-display { font-family: 'Fraunces', serif; }
        .font-body { font-family: 'Inter', sans-serif; }
        .font-urdu { font-family: 'Noto Nastaliq Urdu', serif; }
      `}</style>

      <div className="flex flex-col gap-6">
        {/* Page header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className={`text-3xl ${headingClass}`} style={{ color: COLORS.ink }}>
              {t("agent.commissions.title")}
            </h1>
            <p className="mt-1.5 text-sm" style={{ color: COLORS.muted }}>
              {t("agent.commissions.subtitle")}
            </p>
          </div>
        </div>

        {/* Load error */}
        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: COLORS.errorBg, color: COLORS.errorText }}>
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              {(t("agent.commissions.loadError") || "Couldn't load commissions")}: {loadError}
            </div>
            <button
              onClick={fetchCommissions}
              className="rounded-lg border px-3 py-1 text-xs font-medium"
              style={{ borderColor: COLORS.errorText }}
            >
              {t("agent.commissions.retry") || "Retry"}
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border bg-white py-16 text-sm" style={{ borderColor: COLORS.border, color: COLORS.muted }}>
            <Loader2 size={18} className="animate-spin" />
            {t("agent.commissions.loading") || "Loading commissions…"}
          </div>
        ) : (
          <>
            {/* Stat cards */}
            <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <StatCard isUr={isUr} icon={Wallet} label={t("agent.commissions.stats.totalEarned")} value={formatAgentCurrency(totals.earned, t)} iconBg="#e2ecd9" iconColor={COLORS.leaf} />
              <StatCard isUr={isUr} icon={TrendingUp} label={t("agent.commissions.stats.paidOut")} value={formatAgentCurrency(totals.paid, t)} iconBg={COLORS.greige} iconColor={COLORS.forest} />
              <StatCard isUr={isUr} icon={Clock} label={t("agent.commissions.stats.pendingPayout")} value={formatAgentCurrency(totals.pending, t)} iconBg="#f5e6c5" iconColor={COLORS.goldDark} />
              <StatCard isUr={isUr} icon={Percent} label={t("agent.commissions.stats.avgRate")} value={`${totals.avgRate.toFixed(1)}%`} iconBg={COLORS.greige} iconColor={COLORS.muted} />
            </div>

            <div className="grid gap-6" style={{ gridTemplateColumns: "2fr 1fr" }}>
              {/* Commission table */}
              <div className="rounded-2xl border bg-white" style={{ borderColor: COLORS.border }}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5" style={{ borderColor: COLORS.border }}>
                  <h2 className={`text-lg ${headingClass}`} style={{ color: COLORS.ink }}>
                    {t("agent.commissions.commissionHistory")}
                  </h2>
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: COLORS.border }}>
                      <Search size={16} color={COLORS.iconMuted} />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t("agent.common.searchOrderBuyer")}
                        className="w-44 border-none bg-transparent text-sm outline-none"
                        style={{ color: COLORS.ink }}
                      />
                    </div>
                    <div className="relative">
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="appearance-none rounded-lg border bg-white py-2 pl-3 pr-8 text-sm"
                        style={{ borderColor: COLORS.border, color: COLORS.ink }}
                      >
                        <option value="all">{t("agent.common.allStatuses")}</option>
                        <option value="paid">{t("agent.common.status.paid")}</option>
                        <option value="pending">{t("agent.common.status.pending")}</option>
                        <option value="reversed">{t("agent.common.status.reversed")}</option>
                      </select>
                      <ChevronDown size={16} color={COLORS.iconMuted} className="pointer-events-none absolute right-2.5 top-2.5" />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.order")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.consignment")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.buyer")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.saleAmount")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.rate")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.commission")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={thStyle}>{t("agent.common.table.status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r) => (
                        <tr key={r.id} className="border-t" style={{ borderColor: COLORS.border }}>
                          <td className="px-5 py-4 text-sm font-semibold" style={{ color: COLORS.ink }}>#{r.orderId}</td>
                          <td className="px-5 py-4 text-sm" style={{ color: COLORS.muted }}>{r.consignedId == null ? "—" : `#${r.consignedId}`}</td>
                          <td className="px-5 py-4 text-sm">{r.buyerName ? trader(r.buyerName) : "—"}</td>
                          <td className="px-5 py-4 text-sm">{r.saleAmount == null ? "—" : formatAgentCurrency(r.saleAmount, t)}</td>
                          <td className="px-5 py-4 text-sm">{r.rate}%</td>
                          <td className="px-5 py-4 text-sm font-semibold" style={{ color: COLORS.ink }}>
                            {formatAgentCurrency(r.commissionAmount, t)}
                          </td>
                          <td className="px-5 py-4 text-sm">
                            <StatusBadge meta={STATUS_META[r.payoutStatus]} />
                          </td>
                        </tr>
                      ))}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-sm" style={{ color: COLORS.muted }}>
                            {t("agent.commissions.noResults")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Side column */}
              <div className="flex flex-col gap-6">
                {/* Pending payout — dark forest panel */}
                <div className="rounded-2xl p-6 text-white" style={{ backgroundColor: COLORS.forest }}>
                  <div className="mb-4 flex items-center gap-2">
                    <Clock size={20} color={COLORS.gold} />
                    <h3 className={`text-lg ${headingClass}`}>
                      {t("agent.commissions.pendingPayout")}
                    </h3>
                  </div>
                  {pendingPreview.length > 0 ? (
                    <div className="flex flex-col gap-3">
                      {pendingPreview.map((r) => (
                        <div key={r.id} className="flex justify-between text-sm">
                          <span style={{ color: "rgba(255,255,255,0.9)" }}>{r.buyerName ? trader(r.buyerName) : `#${r.orderId}`}</span>
                          <span className="font-semibold">{formatAgentCurrency(r.commissionAmount, t)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm" style={{ color: "rgba(255,255,255,0.7)" }}>
                      {t("agent.commissions.nothingPending")}
                    </p>
                  )}
                </div>

                {/* This month summary */}
                <div className="rounded-2xl border bg-white p-6" style={{ borderColor: COLORS.border }}>
                  <h3 className={`text-lg ${headingClass}`} style={{ color: COLORS.ink }}>
                    {t("agent.common.thisMonth")}
                  </h3>
                  <div className="mt-4 flex flex-col gap-3 text-sm">
                    <div className="flex justify-between">
                      <span style={{ color: COLORS.muted }}>{t("agent.commissions.thisMonth.ordersCommissioned")}</span>
                      <span className="font-semibold" style={{ color: COLORS.ink }}>{month.count}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: COLORS.muted }}>{t("agent.commissions.thisMonth.totalCommission")}</span>
                      <span className="font-semibold" style={{ color: COLORS.ink }}>{formatAgentCurrency(month.earned, t)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: COLORS.muted }}>{t("agent.commissions.thisMonth.avgRate")}</span>
                      <span className="font-semibold" style={{ color: COLORS.ink }}>{month.avgRate.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
