import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LoginPage from "./common/LoginPage";
import SignupPage from "./common/SignupPage";
import Layout from "./common/Layout";
import { getStoredUser } from "./handlers/auth";

import AgentDashboard from "./agent/AgentDashboard";
import AgentInventory from "./agent/AgentInventory";
import AgentPriceRecommendations from "./agent/AgentPriceRecommendations";
import AgentBuyers from "./agent/AgentBuyers";
import AgentSuppliers from "./agent/AgentSuppliers";
import AgentProducts from "./agent/AgentProducts";
import AgentCreateSale from "./agent/AgentCreateSale";
import AgentConsignmentIntake from "./agent/AgentConsignmentIntake";
import AgentOrders from "./agent/AgentOrders";
import AgentPayments from "./agent/AgentPayments";
import AgentReceipts from "./agent/AgentReceipts";
import AgentCommissions from "./agent/AgentCommissions";
import AgentSettlements from "./agent/AgentSettlements";
import AgentLedger from "./agent/AgentLedger";

import AdminAgent from "./admin/AdminAgent";
import AdminDashboard from "./admin/AdminDashboard";
import AdminSalesOverview from "./admin/AdminSalesOverview";
import AdminCommissionsOverview from "./admin/AdminCommissionsOverview";
import AdminOutstandingBalances from "./admin/AdminOutstandingBalances";
import AdminSuppliersBuyers from "./admin/AdminSuppliersBuyers";
import ProfileSettings from "./common/ProfileSettings";

// V2 has two kinds of login: ADMIN and COMMISSION_AGENT. Suppliers and buyers
// are records the agent manages, so the old /supplier and /buyer areas are gone.

// Keeps signed-out users, and users of the other role, out of an area.
function RequireRole({ role, children }) {
  const user = getStoredUser();
  const signedIn = Boolean(localStorage.getItem("access_token"));
  if (!signedIn || !user || user.role !== role) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        {/* Commission Agent area */}
        <Route
          path="/agent"
          element={
            <RequireRole role="COMMISSION_AGENT">
              <Layout role="agent" />
            </RequireRole>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AgentDashboard />} />
          <Route path="inventory" element={<AgentInventory />} />
          <Route path="price-recommendations" element={<AgentPriceRecommendations />} />
          <Route path="buyers" element={<AgentBuyers />} />
          <Route path="suppliers" element={<AgentSuppliers />} />
          <Route path="products" element={<AgentProducts />} />
          <Route path="consignment-intake" element={<AgentConsignmentIntake />} />
          <Route path="create-sale" element={<AgentCreateSale />} />
          <Route path="orders" element={<AgentOrders />} />
          <Route path="payments" element={<AgentPayments />} />
          <Route path="receipts" element={<AgentReceipts />} />
          <Route path="commissions" element={<AgentCommissions />} />
          <Route path="settlements" element={<AgentSettlements />} />
          <Route path="ledger" element={<AgentLedger />} />
          <Route path="profile" element={<ProfileSettings />} />
          {/* a not-yet-routed agent page lands on the dashboard, not the login screen */}
          <Route path="*" element={<Navigate to="/agent/dashboard" replace />} />
        </Route>

        {/* Admin — live agent approvals with local-only preview reports */}
        <Route
          path="/admin"
          element={
            <RequireRole role="ADMIN">
              <Layout role="admin" />
            </RequireRole>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="agents" element={<AdminAgent />} />
          <Route path="sales" element={<AdminSalesOverview />} />
          <Route path="commissions" element={<AdminCommissionsOverview />} />
          <Route path="balances" element={<AdminOutstandingBalances />} />
          <Route path="parties" element={<AdminSuppliersBuyers />} />
          <Route path="profile" element={<ProfileSettings />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
