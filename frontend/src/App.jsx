import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { InventoryProvider, useInventory } from "./context/InventoryContext";
import { AuthScreen } from "./components/AuthScreen";
import { Layout } from "./components/Layout";
import { DashboardPage } from "./pages/DashboardPage";
import { ProductsPage } from "./pages/ProductsPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { ForecastingPage } from "./pages/ForecastingPage";
import { PurchasesPage } from "./pages/PurchasesPage";
import { SalesPage } from "./pages/SalesPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { MovementsPage } from "./pages/MovementsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { TeamRolesPage } from "./pages/TeamRolesPage";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { SettingsPage } from "./pages/SettingsPage";
function AppRoutes() {
  const { authReady, user } = useInventory();
  if (!authReady) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading workspace...</p>
      </div>;
  }
  if (!user) {
    return <AuthScreen />;
  }
  return <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/categories" element={<CategoriesPage />} />
        <Route path="/forecasting" element={<ForecastingPage />} />
        <Route path="/purchases" element={<PurchasesPage />} />
        <Route path="/sales" element={<SalesPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/movements" element={<MovementsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/team" element={<TeamRolesPage />} />
        <Route path="/audit-logs" element={<AuditLogsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>;
}
function App() {
  return <ErrorBoundary>
      <BrowserRouter>
        <InventoryProvider>
          <AppRoutes />
        </InventoryProvider>
      </BrowserRouter>
    </ErrorBoundary>;
}
export {
  App as default
};
