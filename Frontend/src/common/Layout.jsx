import { useState } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import {
  Leaf,
  LayoutDashboard,
  Sprout,
  ShoppingCart,
  User,
  LogOut,
  Bell,
  Truck,
  ClipboardList,
  ListOrdered,
  Percent,
  Landmark,
  X,
  Boxes,
  Sparkles,
  Wallet,
  FileText,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import LanguageSelector from "../i18n/LanguageSelector";
import { getStoredUser, logout } from "../handlers/auth";
import Topbar from "./Topbar";

const COLORS = {
  forest: "#1e4620",
  forestDark: "#122b15",
  leaf: "#4d8b3d",
  gold: "#f0b84c",
  cream: "#faf8f2",
  greige: "#eef0e9",
  ink: "#17231a",
  sub: "#6b7568",
};

// Pages backed by supported APIs or clearly marked local preview data.
const NAV_CONFIG = {
  agent: {
    subtitleKey: "common.roles.agent",
    links: [
      { to: "/agent/dashboard", labelKey: "common.nav.dashboard", icon: LayoutDashboard },
      { to: "/agent/inventory", labelKey: "common.nav.inventory", icon: Boxes },
      { to: "/agent/price-recommendations", labelKey: "common.nav.priceInsights", icon: Sparkles },
      { to: "/agent/buyers", labelKey: "common.nav.buyers", icon: User },
      { to: "/agent/suppliers", labelKey: "common.nav.suppliers", icon: Truck },
      { to: "/agent/products", labelKey: "common.nav.products", icon: Sprout },
      { to: "/agent/consignment-intake", labelKey: "common.nav.consignments", icon: ClipboardList },
      { to: "/agent/create-sale", labelKey: "common.nav.createSale", icon: ShoppingCart },
      { to: "/agent/orders", labelKey: "common.nav.orders", icon: ListOrdered },
      { to: "/agent/payments", labelKey: "common.nav.payments", icon: Wallet },
      { to: "/agent/receipts", labelKey: "common.nav.receipts", icon: Wallet },
      { to: "/agent/commissions", labelKey: "common.nav.commissions", icon: Percent },
      { to: "/agent/settlements", labelKey: "common.nav.settlements", icon: Landmark },
      { to: "/agent/ledger", labelKey: "common.nav.ledger", icon: FileText },
      { to: "/agent/profile", labelKey: "common.nav.profile", icon: User },
    ],
  },
  admin: {
    subtitleKey: "common.roles.admin",
    links: [
      { to: "/admin/dashboard", labelKey: "common.nav.dashboard", icon: LayoutDashboard },
      { to: "/admin/agents", labelKey: "common.nav.agents", icon: User },
      { to: "/admin/sales", labelKey: "common.nav.salesOverview", icon: ShoppingCart },
      { to: "/admin/commissions", labelKey: "common.nav.commissionsOverview", icon: Percent },
      { to: "/admin/balances", labelKey: "common.nav.outstandingBalances", icon: Wallet },
      { to: "/admin/parties", labelKey: "common.nav.buyersSuppliers", icon: Truck },
      { to: "/admin/profile", labelKey: "common.nav.profile", icon: User },
    ],
  },
};

export default function Layout({ role }) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const config = NAV_CONFIG[role] || NAV_CONFIG.agent;

  // The backend has no "get my profile" endpoint; login returns the name,
  // and auth.js keeps it for the session.
  const displayName = getStoredUser()?.name ?? "";
  const initials = displayName
    ? displayName
        .split(" ")
        .map((w) => w[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "";

  const handleLogout = () => {
    // clear the stored tokens too — navigating away alone left the session valid
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex font-body" style={{ backgroundColor: COLORS.cream }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600&display=swap');
        .font-display { font-family: 'Fraunces', serif; }
        .font-body { font-family: 'Inter', sans-serif; }
      `}</style>

      {/* backdrop — dims content behind the overlapping sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ backgroundColor: "rgba(23,35,26,0.45)" }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* sidebar — fixed overlay, slides over content */}
      <aside
        className={`w-64 shrink-0 flex flex-col justify-between py-6 fixed inset-y-0 left-0 z-50 transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ backgroundColor: COLORS.forest }}
      >
        <div className="flex flex-col h-full min-h-0">
          <div className="flex items-center justify-between px-6 mb-6 shrink-0">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: COLORS.gold }}
              >
                <Leaf size={16} color={COLORS.forestDark} />
              </div>
              <span className="font-display text-white text-lg">AISAMMS</span>
            </div>
            <button onClick={() => setSidebarOpen(false)}>
              <X size={20} color="#c9d9c2" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto flex flex-col gap-1 px-3">
            {config.links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors shrink-0"
                style={({ isActive }) =>
                  isActive
                    ? { backgroundColor: COLORS.gold, color: COLORS.forestDark, fontWeight: 500 }
                    : { color: "#c9d9c2" }
                }
              >
                <link.icon size={17} />
                {t(link.labelKey)}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="px-3 shrink-0 pt-4">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm w-full"
            style={{ color: "#c9d9c2" }}
          >
            <LogOut size={17} />
            {t("common.logout")}
          </button>
        </div>
      </aside>

      {/* main column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* topbar */}
        <Topbar
          showMenuButton
          onMenuClick={() => setSidebarOpen((v) => !v)}
          rightContent={
            <>
              <LanguageSelector />
              <button className="relative">
                <Bell size={19} color={COLORS.sub} />
                <span
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full"
                  style={{ backgroundColor: COLORS.gold }}
                />
              </button>
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium"
                  style={{ backgroundColor: COLORS.greige, color: COLORS.forest }}
                >
                  {initials}
                </div>
                <div className="hidden sm:block leading-tight">
                  <p className="text-sm font-medium" style={{ color: COLORS.ink }}>
                    {displayName}
                  </p>
                  <p className="text-xs" style={{ color: COLORS.sub }}>
                    {t(config.subtitleKey)}
                  </p>
                </div>
              </div>
            </>
          }
        />

        {/* page content */}
        <main className="flex-1 overflow-y-auto p-6 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}