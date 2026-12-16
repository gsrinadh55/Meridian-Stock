import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  FileBarChart2,
  FolderTree,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: BarChart3 },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/categories', label: 'Categories', icon: FolderTree },
  { to: '/forecasting', label: 'Demand Forecast', icon: TrendingUp },
  { to: '/purchases', label: 'Purchases', icon: Truck },
  { to: '/sales', label: 'Sales & Returns', icon: ShoppingBag },
  { to: '/suppliers', label: 'Suppliers', icon: Building2 },
  { to: '/movements', label: 'Stock Ledger', icon: ArrowLeftRight },
  { to: '/reports', label: 'Reports & Exports', icon: FileBarChart2 },
  { to: '/team', label: 'Team & Roles', icon: Users },
  { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/': 'Overview',
  '/products': 'Products',
  '/categories': 'Categories',
  '/forecasting': 'Demand Forecast',
  '/purchases': 'Purchases',
  '/sales': 'Sales & Returns',
  '/suppliers': 'Suppliers',
  '/movements': 'Stock Ledger',
  '/reports': 'Reports & Exports',
  '/team': 'Team & Roles',
  '/audit-logs': 'Audit Logs',
  '/settings': 'Settings',
};

function triggerCsvDownload(filename, csvContent) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function Layout({ children }) {
  const {
    profile,
    user,
    isDemo,
    analytics,
    loadingData,
    seeding,
    refreshData,
    resetDemoData,
    logout,
    errorMessage,
    clearError,
  } = useInventory();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'Workspace';
  const lowStockCount = analytics?.kpis.lowStockCount ?? 0;
  const alerts = analytics?.alerts ?? [];

  useEffect(() => {
    if (!alertsOpen) return;
    const handleClickOutside = (e) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [alertsOpen]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Meridian Stock
          </span>
          {isDemo && (
            <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-emerald-100 text-emerald-800 rounded">
              Demo
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.to === '/products' && lowStockCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-amber-600 font-semibold">
                  {lowStockCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2.5 shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900 truncate">
            {profile?.businessName || 'Inventory Workspace'}
          </p>
          <p className="text-xs text-slate-500 truncate">
            {profile?.displayName || user?.displayName || user?.email}
            {profile?.role ? ` · ${profile.role}` : ''}
          </p>
        </div>
        {isDemo && (
          <button
            type="button"
            onClick={resetDemoData}
            disabled={seeding}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {seeding ? 'Resetting...' : 'Reset Demo Data'}
          </button>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          {isDemo ? 'Exit Demo' : 'Sign out'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-x-hidden">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-lg shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {profile?.businessName || 'Workspace'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                aria-expanded={alertsOpen}
                aria-label="Open stock alerts notification center"
              >
                <Bell className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden xs:inline sm:inline">Alerts</span>
                {alerts.length > 0 && (
                  <span className="font-mono tabular-nums font-semibold text-amber-700">
                    ({alerts.length})
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 mt-2 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span className="font-display text-xs font-semibold text-slate-900">
                        Stock & Replenishment Alerts
                      </span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {alerts.length} active
                    </span>
                  </div>

                  {alerts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      All active SKUs are within healthy stock bounds.
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {alerts.slice(0, 10).map((alert) => (
                        <div
                          key={alert.id}
                          className="px-4 py-3 hover:bg-slate-50 transition-colors space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {alert.productName}
                            </p>
                            <span
                              className={`text-xs font-semibold shrink-0 ${
                                alert.severity === 'critical'
                                  ? 'text-red-700'
                                  : alert.severity === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {alert.severity === 'critical'
                                ? 'Critical'
                                : alert.severity === 'warning'
                                  ? 'Low Stock'
                                  : 'Overstock'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{alert.message}</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {alert.sku} · On hand {alert.currentStock}
                            </span>
                            {alert.recommendedOrderQty > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAlertsOpen(false);
                                  navigate(
                                    `/purchases?productId=${alert.productId}&qty=${alert.recommendedOrderQty}`,
                                  );
                                }}
                                className="text-xs font-medium text-slate-900 hover:underline whitespace-nowrap"
                              >
                                Order +{alert.recommendedOrderQty}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setAlertsOpen(false);
                                  navigate(`/forecasting?productId=${alert.productId}`);
                                }}
                                className="text-xs font-medium text-slate-700 hover:underline whitespace-nowrap"
                              >
                                Inspect Forecast
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        navigate('/forecasting');
                      }}
                      className="font-medium text-slate-700 hover:text-slate-900"
                    >
                      Open Demand Forecast
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-slate-500 hover:text-slate-900"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => refreshData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              aria-label="Sync workspace data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync data</span>
            </button>
          </div>
        </header>

        {isDemo && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
            <span>
              <strong>Demo Mode:</strong> Exploring <strong>{profile?.businessName || 'Bang Supply Co.'}</strong> ({profile?.role || 'owner'}). Changes stay in this browser and never affect real accounts.
            </span>
            <button
              type="button"
              onClick={resetDemoData}
              disabled={seeding}
              className="font-semibold text-emerald-800 hover:underline whitespace-nowrap"
            >
              {seeding ? 'Resetting...' : 'Reset Demo Data'}
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="mx-3 sm:mx-6 lg:mx-8 mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4 text-sm text-red-800">
            <span className="break-words">{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}

export { Layout, triggerCsvDownload };
