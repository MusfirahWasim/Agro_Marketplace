import { useEffect, useMemo, useRef, useState } from "react";
import {
  Truck,
  PackagePlus,
  ClipboardCheck,
  Users,
  ChevronDown,
  Search,
  Loader2,
  AlertCircle,
  Check,
  X,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { localizeTrader, formatAgentDate } from "./agentLocale";
import { listSuppliers } from "../handlers/supplier";
import { listSupplies, createSupply } from "../handlers/supplier_supply";
import { listProducts } from "../handlers/product";
import { createConsignment, listConsignments, updateConsignmentStatus } from "../handlers/consignment";

/**
 * AgentConsignmentIntake.jsx
 * Commission Agent — taking a supplier's stock on consignment, and
 * reviewing/confirming recent intakes. Wired to the V2 API.
 *
 * V2 FLOW: suppliers don't log in, so the agent records what a supplier
 * hands over (a "supply": product + quantity + the supplier's cost), then
 * consigns some or all of it at a selling price. The form supports both:
 *   - pick stock the supplier already has on file, or
 *   - "Record new stock received…", which creates the supply first and then
 *     consigns it. If the consignment step fails after the stock was
 *     recorded, the new stock stays selected so a retry doesn't record it twice.
 *
 * The agent sets: quantity_consigned, selling_price_per_unit (what THEY resell
 * at — separate from the supplier's cost), an optional commission_rate (the
 * agent's default applies if omitted) and payment_term ("cash" | "credit").
 *
 * STATUS MODEL: pending -> confirmed/cancelled, confirmed -> completed/
 * cancelled. Only a confirmed consignment with stock left can be sold.
 * Confirm/cancel are wired on pending rows here since this is where an agent
 * acts on an intake they just created.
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
  border: "#d9ddce",
  muted: "#6b7568",
  iconMuted: "#909685",
  label: "#4a5240",
  errorBg: "#faeaea",
  errorText: "#b5544a",
};

// API consignment -> the shape this page renders. Decimals arrive as strings.
function normalizeConsignment(raw) {
  return {
    id: raw.consignment_id,
    supplyId: raw.supplier_supply_id,
    itemName: raw.product_name ?? null,
    supplierId: raw.supplier_id ?? null,
    supplierName: raw.supplier_name ?? null,
    unit: raw.unit ?? "kg",
    quantity: Number(raw.quantity_consigned),
    sellingPrice: Number(raw.selling_price_per_unit),
    commissionRate: raw.commission_rate == null ? null : Number(raw.commission_rate),
    paymentTerm: raw.payment_term,
    status: raw.status, // "pending" | "confirmed" | "completed" | "cancelled"
    date: raw.consigned_at ?? null,
  };
}

// the server accepts up to 3 decimals; avoid float noise like 0.30000000000000004
const round3 = (n) => Math.round(n * 1000) / 1000;

function emptyForm() {
  return {
    supplyId: "", // an existing supply id, or "new"
    quantity: "",
    sellingPrice: "",
    commissionRate: "",
    paymentTerm: "credit",
    productId: "",
    received: "",
    costPerUnit: "",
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
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full" style={{ background: iconBg }}>
        <Icon size={20} color={iconColor} strokeWidth={2} />
      </div>
      <div className={`text-2xl ${isUr ? "font-urdu" : "font-display"}`} style={{ color: COLORS.ink }}>
        {value}
      </div>
      <div className="mt-1 text-sm" style={{ color: COLORS.muted }}>{label}</div>
    </div>
  );
}

const fieldLabelClass = "mb-1.5 block text-xs font-medium";
const inputClass = "w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition-colors focus:ring-2";

export default function AgentConsignmentIntake() {
  const { language, t } = useLanguage();
  const isUr = language === "ur";
  const trader = (name) => (name ? localizeTrader(name, language) : "");
  const headingClass = isUr ? "font-urdu" : "font-display";

  const STATUS_META = {
    confirmed: { label: t("agent.common.status.confirmed"), dot: COLORS.leaf, text: "#3f6b32", bg: "#e2ecd9" },
    completed: { label: t("agent.common.status.completed"), dot: COLORS.forest, text: COLORS.forest, bg: COLORS.greige },
    pending: { label: t("agent.common.status.awaitingConfirmation"), dot: COLORS.gold, text: "#8a6413", bg: "#f5e6c5" },
    cancelled: { label: t("agent.common.status.cancelled"), dot: COLORS.errorText, text: COLORS.errorText, bg: COLORS.errorBg },
  };

  // --- recent intakes list ---
  const [intakes, setIntakes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [transitioningId, setTransitioningId] = useState(null);
  const [actionError, setActionError] = useState(null);

  async function fetchIntakes() {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await listConsignments();
    if (error) {
      setLoadError(error);
      setIntakes([]);
    } else {
      setIntakes((data ?? []).map(normalizeConsignment));
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchIntakes();
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return intakes.filter((r) => {
      const matchesQuery =
        !q ||
        (r.itemName ?? "").toLowerCase().includes(q) ||
        trader(r.supplierName).toLowerCase().includes(q) ||
        String(r.id).includes(q);
      const matchesStatus = statusFilter === "all" || r.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [intakes, query, statusFilter, language]);

  const totals = useMemo(() => {
    const now = new Date();
    const thisMonthItems = intakes.filter((r) => {
      if (!r.date) return false;
      const d = new Date(r.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    const totalQty = intakes.reduce((s, r) => s + (r.quantity ?? 0), 0);
    const pendingCount = intakes.filter((r) => r.status === "pending").length;
    const activeSuppliers = new Set(intakes.map((r) => r.supplierId ?? r.supplierName).filter(Boolean)).size;
    return { totalQty, pendingCount, activeSuppliers, thisMonth: thisMonthItems.length };
  }, [intakes]);

  const pendingItems = intakes.filter((r) => r.status === "pending").slice(0, 4);

  async function handleTransition(consignmentId, status) {
    setActionError(null);
    setTransitioningId(consignmentId);
    const { error } = await updateConsignmentStatus(consignmentId, status);
    if (error) {
      setActionError(error);
    } else {
      setIntakes((prev) => prev.map((r) => (r.id === consignmentId ? { ...r, status } : r)));
    }
    setTransitioningId(null);
  }

  // quietly re-read the list after a new intake (no spinner flash)
  async function refreshIntakes() {
    const { data } = await listConsignments();
    if (data) setIntakes(data.map(normalizeConsignment));
  }

  // --- intake form ---
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const latestSupplier = useRef("");
  const [supplies, setSupplies] = useState([]);
  const [suppliesLoading, setSuppliesLoading] = useState(false);
  const [suppliesError, setSuppliesError] = useState(null);

  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadLookups() {
      const [supRes, prodRes] = await Promise.all([
        listSuppliers({ limit: 500 }),
        listProducts({ limit: 500 }),
      ]);
      if (cancelled) return;
      if (supRes.data) setSuppliers(supRes.data.filter((s) => s.active_status));
      if (prodRes.data) setProducts(prodRes.data);
      const problems = [supRes.error, prodRes.error].filter(Boolean);
      if (problems.length) setSuppliesError(problems.join(" · "));
    }
    loadLookups();
    return () => {
      cancelled = true;
    };
  }, []);

  // stock a supplier already has that can still be consigned
  async function fetchSupplies(id) {
    const { data, error } = await listSupplies(id);
    if (error) return { error };
    return {
      data: data.filter((s) => s.status === "available" && Number(s.quantity_available) > 0),
    };
  }

  async function handlePickSupplier(id) {
    latestSupplier.current = id;
    setSupplierId(id);
    setSupplies([]);
    setSuppliesError(null);
    setSubmitError(null);
    setForm((f) => ({ ...f, supplyId: "" }));
    if (!id) return;
    setSuppliesLoading(true);
    const { data, error } = await fetchSupplies(id);
    if (latestSupplier.current !== id) return; // a newer pick superseded this one
    setSuppliesLoading(false);
    if (error) setSuppliesError(error);
    else setSupplies(data);
  }

  function handleChange(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  const isNewStock = form.supplyId === "new";
  const selectedSupply = supplies.find((s) => String(s.supplier_supply_id) === String(form.supplyId));
  const selectedProduct = products.find((p) => String(p.product_id) === String(form.productId));
  const maxQuantity = isNewStock
    ? Number(form.received) || undefined
    : selectedSupply
      ? Number(selectedSupply.quantity_available)
      : undefined;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    if (!supplierId) return setSubmitError("Select the supplier first.");
    if (!form.supplyId) return setSubmitError("Select stock to consign, or record new stock.");
    if (!form.sellingPrice) return setSubmitError("Enter the selling price per unit.");

    const received = Number(form.received);
    if (isNewStock && (!form.productId || !(received > 0) || !(Number(form.costPerUnit) > 0))) {
      return setSubmitError("Choose the product and enter the quantity received and the cost per unit.");
    }
    // for new stock, leaving the quantity blank consigns everything received
    const quantity = form.quantity === "" ? (isNewStock ? received : NaN) : Number(form.quantity);
    if (!(quantity > 0)) return setSubmitError("Enter the quantity to consign.");
    if (maxQuantity !== undefined && quantity > maxQuantity) {
      return setSubmitError(`Only ${maxQuantity} available to consign.`);
    }

    setSubmitting(true);
    let supplyId = Number(form.supplyId);

    if (isNewStock) {
      const { data: supply, error: supplyError } = await createSupply(Number(supplierId), {
        product_id: Number(form.productId),
        quantity_available: round3(received),
        cost_per_unit: Number(form.costPerUnit),
      });
      if (supplyError) {
        setSubmitting(false);
        return setSubmitError(supplyError);
      }
      supplyId = supply.supplier_supply_id;
    }

    const { data, error } = await createConsignment({
      supplier_supply_id: supplyId,
      quantity_consigned: round3(quantity),
      selling_price_per_unit: Number(form.sellingPrice),
      payment_term: form.paymentTerm,
      ...(form.commissionRate ? { commission_rate: Number(form.commissionRate) } : {}),
    });

    if (error) {
      if (isNewStock) {
        // the stock IS recorded now — select it so a retry doesn't record it twice
        const fresh = await fetchSupplies(supplierId);
        if (fresh.data) setSupplies(fresh.data);
        setForm((f) => ({ ...f, supplyId: String(supplyId), quantity: String(round3(quantity)) }));
        setSubmitError(
          `The stock was recorded, but the consignment failed: ${error}. It's selected above — fix the details and try again.`
        );
      } else {
        setSubmitError(error);
      }
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
    if (data) refreshIntakes();
    setForm(emptyForm());
    setSupplies([]);
    setSupplierId("");
    latestSupplier.current = "";
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 2500);
  }

  return (
    <div dir={isUr ? "rtl" : "ltr"} className="min-h-screen p-6 font-body" style={{ backgroundColor: COLORS.cream }}>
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
              {t("agent.consignmentIntake.title")}
            </h1>
            <p className="mt-1.5 text-sm" style={{ color: COLORS.muted }}>
              {t("agent.consignmentIntake.subtitle")}
            </p>
          </div>
        </div>

        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: COLORS.errorBg, color: COLORS.errorText }}>
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              {(t("agent.consignmentIntake.loadError") || "Couldn't load intakes")}: {loadError}
            </div>
            <button onClick={fetchIntakes} className="rounded-lg border px-3 py-1 text-xs font-medium" style={{ borderColor: COLORS.errorText }}>
              {t("agent.commissions.retry") || "Retry"}
            </button>
          </div>
        )}
        {actionError && (
          <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: COLORS.errorBg, color: COLORS.errorText }}>
            <AlertCircle size={16} />
            {actionError}
          </div>
        )}

        {/* Stat cards */}
        <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <StatCard isUr={isUr} icon={Truck} label={t("agent.consignmentIntake.stats.receivedThisMonth")} value={totals.thisMonth} iconBg="#e2ecd9" iconColor={COLORS.leaf} />
          <StatCard isUr={isUr} icon={PackagePlus} label={t("agent.consignmentIntake.stats.totalQuantityIntake")} value={totals.totalQty.toLocaleString()} iconBg="#e2ecd9" iconColor={COLORS.leaf} />
          <StatCard isUr={isUr} icon={ClipboardCheck} label={t("agent.consignmentIntake.stats.awaitingConfirmation")} value={totals.pendingCount} iconBg="#f5e6c5" iconColor={COLORS.goldDark} />
          <StatCard isUr={isUr} icon={Users} label={t("agent.consignmentIntake.stats.activeSuppliers")} value={totals.activeSuppliers} iconBg={COLORS.errorBg} iconColor={COLORS.errorText} />
        </div>

        <div className="grid gap-6" style={{ gridTemplateColumns: "1fr 340px" }}>
          {/* Left column: intake form + recent intakes table */}
          <div className="flex flex-col gap-6">
            {/* Intake form */}
            <div className="rounded-2xl border bg-white p-6" style={{ borderColor: COLORS.border }}>
              <h2 className={`mb-5 text-lg ${headingClass}`} style={{ color: COLORS.ink }}>
                {t("agent.consignmentIntake.recordNewIntake")}
              </h2>

              {/* Step 1: pick the supplier whose stock is being consigned */}
              <div className="mb-5 rounded-lg p-3" style={{ backgroundColor: COLORS.greige }}>
                <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                  Supplier
                </label>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Supplier"
                    value={supplierId}
                    onChange={(e) => handlePickSupplier(e.target.value)}
                    className={`${inputClass} appearance-none`}
                    style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                  >
                    <option value="">Select a supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.supplier_id} value={s.supplier_id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {suppliesLoading && <Loader2 size={16} className="animate-spin" color={COLORS.muted} />}
                </div>
              </div>
              {suppliesError && (
                <p className="mb-4 text-xs" style={{ color: COLORS.errorText }}>{suppliesError}</p>
              )}

              <form onSubmit={handleSubmit}>
                <div className="mb-5 grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
                  <div>
                    <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                      {t("agent.consignmentIntake.form.supply") || "Supply"}
                    </label>
                    <select
                      aria-label="Stock"
                      value={form.supplyId}
                      onChange={(e) => handleChange("supplyId", e.target.value)}
                      disabled={!supplierId}
                      className={`${inputClass} appearance-none disabled:opacity-50`}
                      style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                    >
                      <option value="">{supplierId ? "Select stock" : "Select a supplier first"}</option>
                      {supplierId && <option value="new">+ Record new stock received…</option>}
                      {supplies.map((s) => (
                        <option key={s.supplier_supply_id} value={s.supplier_supply_id}>
                          {s.product_name} — {Number(s.quantity_available)} {s.unit} @ {t("buyer.common.currency")} {Number(s.cost_per_unit)}
                        </option>
                      ))}
                    </select>
                    {selectedSupply && (
                      <p className="mt-1.5 text-xs" style={{ color: COLORS.muted }}>
                        In stock: {Number(selectedSupply.quantity_available)} {selectedSupply.unit}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                      {t("agent.consignmentIntake.form.quantityKg")}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      max={maxQuantity}
                      aria-label="Quantity to consign"
                      value={form.quantity}
                      onChange={(e) => handleChange("quantity", e.target.value)}
                      placeholder={isNewStock ? "All received" : "0"}
                      className={inputClass}
                      style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                      {t("agent.consignmentIntake.form.sellingPricePerUnit") || "Selling price / unit (Rs)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label="Selling price per unit"
                      value={form.sellingPrice}
                      onChange={(e) => handleChange("sellingPrice", e.target.value)}
                      placeholder="0"
                      className={inputClass}
                      style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                      {t("agent.consignmentIntake.form.commissionRate") || "Commission rate % (optional)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      aria-label="Commission rate"
                      value={form.commissionRate}
                      onChange={(e) => handleChange("commissionRate", e.target.value)}
                      placeholder={t("agent.consignmentIntake.form.commissionRatePlaceholder") || "Platform default"}
                      className={inputClass}
                      style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                    />
                  </div>
                  <div>
                                        <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                      {t("agent.consignmentIntake.form.paymentTerm") || "Payment term"}
                    </label>
                    <select
                      aria-label="Payment term"
                      value={form.paymentTerm}
                      onChange={(e) => handleChange("paymentTerm", e.target.value)}
                      className={`${inputClass} appearance-none`}
                      style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                    >
                      <option value="credit">Credit</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                </div>

                {isNewStock && (
                  <div className="mb-5 rounded-lg border p-4" style={{ borderColor: COLORS.border }}>
                    <p className="mb-3 text-xs font-medium" style={{ color: COLORS.label }}>
                      New stock received from this supplier
                    </p>
                    <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
                      <div>
                        <label className={fieldLabelClass} style={{ color: COLORS.label }}>Product</label>
                        <select
                          aria-label="Product"
                          value={form.productId}
                          onChange={(e) => handleChange("productId", e.target.value)}
                          className={`${inputClass} appearance-none`}
                          style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                        >
                          <option value="">Select a product</option>
                          {products.filter((p) => p.active_status).map((p) => (
                            <option key={p.product_id} value={p.product_id}>
                              {p.name} ({p.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                          Quantity received{selectedProduct ? ` (${selectedProduct.unit})` : ""}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label="Quantity received"
                          value={form.received}
                          onChange={(e) => handleChange("received", e.target.value)}
                          placeholder="0"
                          className={inputClass}
                          style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                        />
                      </div>
                      <div>
                        <label className={fieldLabelClass} style={{ color: COLORS.label }}>
                          Supplier's cost per unit (Rs)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label="Cost per unit"
                          value={form.costPerUnit}
                          onChange={(e) => handleChange("costPerUnit", e.target.value)}
                          placeholder="0"
                          className={inputClass}
                          style={{ borderColor: COLORS.border, color: COLORS.ink, background: "#fff" }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {submitError && (
                  <div className="mb-4 rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: COLORS.errorBg, color: COLORS.errorText }}>
                    {submitError}
                  </div>
                )}

                <div className="flex items-center gap-3.5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-medium transition-transform active:scale-[0.99] disabled:opacity-70"
                    style={{ backgroundColor: COLORS.gold, color: COLORS.forestDark }}
                  >
                    {submitting && <Loader2 size={14} className="animate-spin" />}
                    {t("agent.consignmentIntake.recordIntake")}
                  </button>
                  {submitted && (
                    <span className="text-xs font-medium" style={{ color: COLORS.leaf }}>
                      {t("agent.consignmentIntake.submittedMsg")}
                    </span>
                  )}
                </div>
              </form>
            </div>

            {/* Recent intakes table */}
            <div className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: COLORS.border }}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5" style={{ borderColor: COLORS.border }}>
                <h2 className={`text-lg ${headingClass}`} style={{ color: COLORS.ink }}>
                  {t("agent.consignmentIntake.recentIntakes")}
                </h2>
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: COLORS.border }}>
                    <Search size={16} color={COLORS.iconMuted} />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t("agent.common.searchProductSupplier")}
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
                      <option value="confirmed">{t("agent.common.status.confirmed")}</option>
                      <option value="completed">{t("agent.common.status.completed")}</option>
                      <option value="pending">{t("agent.common.status.awaitingConfirmation")}</option>
                      <option value="cancelled">{t("agent.common.status.cancelled")}</option>
                    </select>
                    <ChevronDown size={16} color={COLORS.iconMuted} className="pointer-events-none absolute right-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-14 text-sm" style={{ color: COLORS.muted }}>
                  <Loader2 size={18} className="animate-spin" />
                  {t("agent.consignmentIntake.loading") || "Loading intakes…"}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.consignment")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.supplier")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.product")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.quantity")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.unitPrice")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.date")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }}>{t("agent.common.table.status")}</th>
                        <th className="px-5 py-3 text-left text-xs font-medium" style={{ color: COLORS.muted }} />
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r) => (
                        <tr key={r.id} className="border-t" style={{ borderColor: COLORS.border }}>
                          <td className="px-5 py-4 text-sm font-semibold" style={{ color: COLORS.ink }}>#{r.id}</td>
                          <td className="px-5 py-4 text-sm">{r.supplierName ? trader(r.supplierName) : (r.supplierId ? `#${r.supplierId}` : "—")}</td>
                          <td className="px-5 py-4 text-sm">{r.itemName ?? "—"}</td>
                          <td className="px-5 py-4 text-sm">{(r.quantity ?? 0).toLocaleString()} {r.unit}</td>
                          <td className="px-5 py-4 text-sm">{t("buyer.common.currency")} {r.sellingPrice}</td>
                          <td className="px-5 py-4 text-sm" style={{ color: COLORS.muted }}>{r.date ? formatAgentDate(r.date, language) : "—"}</td>
                          <td className="px-5 py-4 text-sm">
                            <StatusBadge meta={STATUS_META[r.status]} />
                          </td>
                          <td className="px-5 py-4 text-sm">
                            {r.status === "pending" && (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => handleTransition(r.id, "confirmed")}
                                  disabled={transitioningId === r.id}
                                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium disabled:opacity-50"
                                  style={{ borderColor: COLORS.leaf, color: COLORS.leaf }}
                                >
                                  {transitioningId === r.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                  {t("agent.common.confirm") || "Confirm"}
                                </button>
                                <button
                                  onClick={() => handleTransition(r.id, "cancelled")}
                                  disabled={transitioningId === r.id}
                                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium disabled:opacity-50"
                                  style={{ borderColor: COLORS.errorText, color: COLORS.errorText }}
                                >
                                  <X size={12} />
                                  {t("agent.common.cancel") || "Cancel"}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-5 py-10 text-center text-sm" style={{ color: COLORS.muted }}>
                            {t("agent.consignmentIntake.noResults")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Side column */}
          <div className="flex flex-col gap-6">
            {/* Awaiting confirmation — dark forest panel */}
            <div className="rounded-2xl p-6 text-white" style={{ backgroundColor: COLORS.forest }}>
              <div className="mb-4 flex items-center gap-2">
                <ClipboardCheck size={20} color={COLORS.gold} />
                <h3 className={`text-lg ${headingClass}`}>{t("agent.consignmentIntake.awaitingConfirmation")}</h3>
              </div>
              {pendingItems.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {pendingItems.map((r) => (
                    <div key={r.id} className="flex justify-between text-sm">
                      <span style={{ color: "rgba(255,255,255,0.9)" }}>{r.itemName ?? `#${r.id}`} · {trader(r.supplierName)}</span>
                      <span className="font-semibold">{(r.quantity ?? 0).toLocaleString()} {r.unit}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.7)" }}>{t("agent.consignmentIntake.nothingAwaiting")}</p>
              )}
            </div>

            {/* This month summary */}
            <div className="rounded-2xl border bg-white p-6" style={{ borderColor: COLORS.border }}>
              <h3 className={`text-lg ${headingClass}`} style={{ color: COLORS.ink }}>
                {t("agent.common.thisMonth")}
              </h3>
              <div className="mt-4 flex flex-col gap-3 text-sm">
                <div className="flex justify-between">
                  <span style={{ color: COLORS.muted }}>{t("agent.consignmentIntake.thisMonth.consignmentsReceived")}</span>
                  <span className="font-semibold" style={{ color: COLORS.ink }}>{totals.thisMonth}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: COLORS.muted }}>{t("agent.consignmentIntake.thisMonth.totalQuantity")}</span>
                  <span className="font-semibold" style={{ color: COLORS.ink }}>{totals.totalQty.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: COLORS.muted }}>{t("agent.consignmentIntake.thisMonth.activeSuppliers")}</span>
                  <span className="font-semibold" style={{ color: COLORS.ink }}>{totals.activeSuppliers}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
