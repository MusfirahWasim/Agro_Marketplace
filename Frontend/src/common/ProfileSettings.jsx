import { useState, useEffect } from "react";
import { Camera, Save, Lock, Loader2 } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { loadDemoProfile, saveDemoProfile } from "../data/demoProfile";

const COLORS = {
  forest: "#1e4620",
  forestDark: "#122b15",
  leaf: "#4d8b3d",
  gold: "#f0b84c",
  cream: "#faf8f2",
  greige: "#eef0e9",
  ink: "#17231a",
  sub: "#6b7568",
  border: "#d9ddce",
};

const ROLE_TO_LABEL_KEY = {
  COMMISSION_AGENT: "common.roles.agent",
  ADMIN: "common.roles.admin",
};

export default function ProfileSettings() {
  const { t } = useLanguage();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    billing_address: "",
    shipping_address: "",
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = loadDemoProfile();
      setProfile(data);
      setForm({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        billing_address: data.billing_address || "",
        shipping_address: data.shipping_address || "",
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, []);

  function handleSave(e) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);
    setSaving(true);

    try {
      const data = saveDemoProfile({ ...profile, ...form });
      setProfile(data);
      setSaveSuccess(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  const initials = (form.name || "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

  const roleLabel = profile ? t(ROLE_TO_LABEL_KEY[profile.role] || "") : "";

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      })
    : "—";

  if (loading) {
    return (
      <div className="font-body flex items-center justify-center py-24" style={{ backgroundColor: COLORS.cream }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600&display=swap');
          .font-display { font-family: 'Fraunces', serif; }
          .font-body { font-family: 'Inter', sans-serif; }
        `}</style>
        <Loader2 size={22} className="animate-spin" color={COLORS.forest} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="font-body py-12 text-center" style={{ backgroundColor: COLORS.cream }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600&display=swap');
          .font-display { font-family: 'Fraunces', serif; }
          .font-body { font-family: 'Inter', sans-serif; }
        `}</style>
        <p className="text-sm" style={{ color: "#b5544a" }}>
          {loadError}
        </p>
      </div>
    );
  }

  return (
    <div className="font-body" style={{ backgroundColor: COLORS.cream }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600&display=swap');
        .font-display { font-family: 'Fraunces', serif; }
        .font-body { font-family: 'Inter', sans-serif; }
      `}</style>

      {/* header */}
      <div className="mb-8">
        <h1 className="font-display text-2xl sm:text-3xl" style={{ color: COLORS.ink }}>
          {t("profile.title")}
        </h1>
        <p className="text-sm mt-1" style={{ color: COLORS.sub }}>
          {t("profile.subtitle")}
        </p>
      </div>
      <div
        role="status"
        className="mb-6 rounded-lg px-4 py-3 text-sm"
        style={{ backgroundColor: "#fdf3de", color: "#8a6413" }}
      >
        {t("profile.demoNotice")}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* main form */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <form
            onSubmit={handleSave}
            className="rounded-xl border p-6"
            style={{ backgroundColor: "white", borderColor: COLORS.greige }}
          >
            {/* avatar */}
            <div className="flex items-center gap-4 mb-6 pb-6 border-b" style={{ borderColor: COLORS.greige }}>
              <div
                className="relative w-16 h-16 rounded-full flex items-center justify-center text-lg font-medium shrink-0"
                style={{ backgroundColor: COLORS.greige, color: COLORS.forest }}
              >
                {initials}
                <button
                  type="button"
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center border-2 border-white"
                  style={{ backgroundColor: COLORS.gold }}
                >
                  <Camera size={12} color={COLORS.forestDark} />
                </button>
              </div>
              <div>
                <p className="font-display text-lg" style={{ color: COLORS.ink }}>
                  {form.name}
                </p>
                <p className="text-xs" style={{ color: COLORS.sub }}>
                  {roleLabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4a5240" }}>
                  {t("profile.fullNameLabel")}
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={50}
                  className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ borderColor: COLORS.border }}
                />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4a5240" }}>
                  {t("profile.emailLabel")}
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  maxLength={50}
                  className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ borderColor: COLORS.border }}
                />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4a5240" }}>
                  {t("profile.phoneLabel")}
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  maxLength={13}
                  className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ borderColor: COLORS.border }}
                />
              </div>

              {/* Split into billing/shipping to match parties.billing_address
                  and parties.shipping_address — two separate columns, not
                  one. Labels are hardcoded plain text, not run through t(),
                  since no translation keys exist yet for this split
                  (translations.js changes are off-limits right now). */}
              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4a5240" }}>
                  Billing address
                </label>
                <input
                  value={form.billing_address}
                  onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                  maxLength={150}
                  className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ borderColor: COLORS.border }}
                />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4a5240" }}>
                  Shipping address
                </label>
                <input
                  value={form.shipping_address}
                  onChange={(e) => setForm({ ...form, shipping_address: e.target.value })}
                  maxLength={150}
                  className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ borderColor: COLORS.border }}
                />
              </div>

              {/* NOTE: the old per-role "extra field" (farm/business name,
                  commission rate, preferred payment method) has been
                  removed entirely — none of the three had a real backend
                  column to save to. See the message accompanying this
                  change for the full breakdown per role. */}
            </div>

            {saveError && (
              <div className="text-sm rounded-lg px-3 py-2 mt-4" style={{ backgroundColor: "#faeaea", color: "#b5544a" }}>
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div className="text-sm rounded-lg px-3 py-2 mt-4" style={{ backgroundColor: "#eaf1e4", color: COLORS.leaf }}>
                {t("profile.demoSaveSuccess")}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium mt-6 disabled:opacity-70"
              style={{ backgroundColor: COLORS.gold, color: COLORS.forestDark }}
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {t("profile.saveChanges")}
            </button>
          </form>

          <section
            className="rounded-xl border p-6"
            style={{ backgroundColor: "white", borderColor: COLORS.greige }}
          >
            <div className="flex items-center gap-2 mb-5">
              <Lock size={16} color={COLORS.forest} />
              <h2 className="font-display text-lg" style={{ color: COLORS.ink }}>
                {t("profile.changePassword")}
              </h2>
            </div>

            <p className="text-sm" style={{ color: COLORS.sub }}>
              {t("profile.demoPasswordUnavailable")}
            </p>
          </section>
        </div>

        {/* side info card */}
        <div
          className="rounded-xl p-6 border h-fit"
          style={{ backgroundColor: COLORS.forest, borderColor: COLORS.forest }}
        >
          <h3 className="font-display text-base text-white mb-4">{t("profile.accountOverview")}</h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span style={{ color: "#c9d9c2" }}>{t("profile.role")}</span>
              <span className="text-white font-medium">{roleLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: "#c9d9c2" }}>{t("profile.accountStatus")}</span>
              <span className="text-white font-medium">
                {profile?.active_status ? t("profile.active") : "Inactive"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: "#c9d9c2" }}>{t("profile.memberSince")}</span>
              <span className="text-white font-medium">{memberSince}</span>
            </div>
            {/* credit_limit is a real field on Party, previously not shown
                anywhere on this page — added here, read-only. It's
                admin-managed (PartyAdminUpdate), not something the party
                can edit about themselves, hence no input for it. */}
            <div className="flex items-center justify-between">
              <span style={{ color: "#c9d9c2" }}>Credit limit</span>
              <span className="text-white font-medium">
                Rs {Number(profile?.credit_limit || 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
