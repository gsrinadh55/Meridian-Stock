import { useState } from 'react';
import { ArrowRight, BarChart3, Layers, Play, ShieldCheck, TrendingUp } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

function AuthScreen() {
  const { loginWithGoogle, enterDemoMode, errorMessage } = useInventory();
  const [demoRole, setDemoRole] = useState('owner');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-hidden">
      <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-12 flex items-center justify-between gap-3 sm:gap-8">
        <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Meridian Stock
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Capabilities
          </a>
          <a href="#forecasting" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Forecasting
          </a>
          <a href="#ledger" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Stock Ledger
          </a>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => enterDemoMode(demoRole)}
            className="px-3 sm:px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Try Demo
          </button>
          <button
            type="button"
            onClick={loginWithGoogle}
            className="px-3 sm:px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Sign in
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 lg:py-20">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-slate-500">
              Inventory Control · Demand Forecasting · Supplier Purchasing
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
              Prevent stockouts and overstocking with quantitative demand planning
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Manage SKUs, suppliers, inbound purchase orders, and outbound sales in one operational ledger—backed by time-series demand forecasting that calculates safety stock, reorder points, and days of supply automatically.
            </p>

            {errorMessage && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800 break-words">
                {errorMessage}
              </div>
            )}

            <div className="pt-2 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={loginWithGoogle}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap w-full sm:w-auto"
                >
                  Continue with Google
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => enterDemoMode(demoRole)}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap w-full sm:w-auto"
                >
                  <Play className="w-4 h-4 text-emerald-700 fill-emerald-700" />
                  Try Demo (Bang Supply Co.)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span>Demo role:</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                  {['owner', 'manager', 'staff'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDemoRole(r)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                        demoRole === r
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <span className="text-slate-400">·</span>
                <span>No signup required · Isolated & resettable</span>
              </div>

              <p className="text-xs text-slate-500">
                Real workspaces are secured by Firebase Authentication & Cloud Firestore.
              </p>
            </div>
          </div>

          <div
            id="capabilities"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Operational Modules Included
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Every workspace connects directly to your isolated Firestore ledger and Express forecasting engine.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              <div id="forecasting" className="py-4 first:pt-0 flex items-start gap-3.5">
                <TrendingUp className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Multi-Model Demand Forecasting
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Moving Average, Weighted Moving Average, Exponential Smoothing, Linear Trend, and Ensemble forecasts with 85% confidence intervals.
                  </p>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3.5">
                <Layers className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Dynamic Reorder & Safety Stock
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Factors supplier lead time and demand variance to flag shortages before stock runs dry and highlight excess overstock.
                  </p>
                </div>
              </div>

              <div id="ledger" className="py-4 flex items-start gap-3.5">
                <BarChart3 className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Fast & Slow Velocity Classification
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Rank products by 30-day turnover, ABC revenue tier, and gross profit margin to optimize working capital.
                  </p>
                </div>
              </div>

              <div className="py-4 last:pb-0 flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Atomic Purchase & Sales Audit Trail
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Every purchase receipt, sale, and cycle-count adjustment atomically updates stock and appends an immutable ledger entry.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export { AuthScreen };
