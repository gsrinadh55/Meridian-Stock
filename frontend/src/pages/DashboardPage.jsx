import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, Database, PackagePlus, TrendingUp } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PageError, PageLoading } from '../components/PageState';

function DashboardPage() {
  const {
    products,
    analytics,
    loadingData,
    seeding,
    errorMessage,
    refreshData,
    analyticsRange,
    setAnalyticsRange,
    loadSampleData,
    formatMoney,
    currencySymbol,
  } = useInventory();
  const navigate = useNavigate();

  if (loadingData && !analytics) {
    return <PageLoading cards={4} />;
  }

  if (errorMessage && products.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  if (products.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-12 max-w-3xl mx-auto mt-6">
        <p className="text-xs font-medium text-slate-500">Workspace Ready</p>
        <h2 className="font-display text-2xl font-bold text-slate-900 mt-2">
          Start tracking inventory and forecasting demand
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-xl">
          Your Firestore workspace is empty. Add your own suppliers and products, or load a curated multi-category warehouse dataset with 40 days of historical sales to inspect demand forecasting, safety stock alerts, and velocity analytics immediately.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={loadSampleData}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Populating workspace...' : 'Load Sample Dataset'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <PackagePlus className="w-4 h-4" />
            Add First Product
          </button>
        </div>
      </div>
    );
  }

  const kpis = analytics?.kpis;
  const alerts = analytics?.alerts ?? [];
  const velocity = analytics?.velocityRanking ?? [];
  const dailyTrends = analytics?.dailyTrends ?? [];
  const categoryBreakdown = analytics?.categoryBreakdown ?? [];
  const fastMovers = velocity.filter((v) => v.velocityClass === 'fast').slice(0, 5);
  const slowMovers = [...velocity]
    .filter((v) => v.velocityClass === 'slow' || v.velocityClass === 'dead')
    .sort((a, b) => a.unitsSold30d - b.unitsSold30d)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Inventory & Demand Overview
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time stock valuation, sales velocity, and replenishment risks across{' '}
            {kpis?.totalProducts ?? 0} active SKUs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          {[14, 30, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setAnalyticsRange(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                analyticsRange === d
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Inventory Cost Value</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {formatMoney(kpis?.inventoryCostValue ?? 0)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {(kpis?.totalUnitsInStock ?? 0).toLocaleString()} units · Retail{' '}
            {formatMoney(kpis?.inventoryRetailValue ?? 0)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sales Revenue ({analyticsRange}d)</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {formatMoney(kpis?.revenue30d ?? 0)}
          </p>
          <p className="text-xs text-emerald-700 font-medium mt-2 tabular-nums">
            Profit {formatMoney(kpis?.profit30d ?? 0)} · {(kpis?.unitsSold30d ?? 0).toLocaleString()}{' '}
            units
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Stock Alerts</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {kpis?.lowStockCount ?? 0}{' '}
            <span className="text-sm font-sans font-normal text-slate-500">low / out</span>
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            <span className={kpis?.outOfStockCount ? 'text-red-700 font-medium' : ''}>
              {kpis?.outOfStockCount ?? 0} out of stock
            </span>{' '}
            · {kpis?.overstockCount ?? 0} overstocked
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Turnover & Open POs</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {(kpis?.inventoryTurnover ?? 0).toFixed(1)}x
            <span className="text-sm font-sans font-normal text-slate-500"> / yr</span>
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {kpis?.pendingPurchaseCount ?? 0} pending POs ·{' '}
            {formatMoney(kpis?.pendingPurchaseValue ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Revenue, Gross Profit & Procurement Spend
              </h3>
              <p className="text-xs text-slate-500">
                Daily commercial performance over the last {analyticsRange} days
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>Revenue (Slate)</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700">Profit (Emerald)</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700">Purchases (Amber)</span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  width={68}
                  tickFormatter={(v) => `${currencySymbol}${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [
                    formatMoney(Number(value ?? 0)),
                    name === 'revenue'
                      ? 'Revenue'
                      : name === 'profit'
                        ? 'Gross Profit'
                        : 'Purchase Spend',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0f172a"
                  strokeWidth={2}
                  fill="#0f172a"
                  fillOpacity={0.08}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="#16a34a"
                  strokeWidth={2}
                  fill="#16a34a"
                  fillOpacity={0.08}
                />
                <Area
                  type="monotone"
                  dataKey="purchaseSpend"
                  stroke="#d97706"
                  strokeWidth={1.75}
                  fill="#d97706"
                  fillOpacity={0.05}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col min-w-0">
          <div className="mb-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Capital Tied Up by Category
            </h3>
            <p className="text-xs text-slate-500">
              On-hand inventory cost valuation vs. {analyticsRange}d revenue
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickFormatter={(v) => `${currencySymbol}${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  tick={{ fontSize: 12, fill: '#334155' }}
                  tickLine={false}
                  axisLine={false}
                  width={88}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [
                    formatMoney(Number(value ?? 0)),
                    name === 'stockValue' ? 'Stock Valuation' : `${analyticsRange}d Revenue`,
                  ]}
                />
                <Bar dataKey="stockValue" fill="#0f172a" radius={[0, 4, 4, 0]} barSize={14} />
                <Bar dataKey="revenue30d" fill="#16a34a" radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Active Stock & Replenishment Alerts
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              ({alerts.length})
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/forecasting')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
          >
            Open Demand Forecast
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {alerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            All active SKUs are currently within healthy stock bounds.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Product / SKU</th>
                  <th className="py-3 px-4">Condition</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Reorder Pt</th>
                  <th className="py-3 px-4 text-right">Days Cover</th>
                  <th className="py-3 px-4 text-right">Suggested Order</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {alerts.slice(0, 8).map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{alert.productName}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {alert.sku} · {alert.supplierName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          alert.severity === 'critical'
                            ? 'text-red-700'
                            : alert.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }`}
                      >
                        {alert.severity === 'critical'
                          ? 'Critical Shortage'
                          : alert.severity === 'warning'
                            ? 'Low Stock'
                            : 'Overstock'}
                      </span>
                      <p className="text-xs text-slate-500 mt-0.5 max-w-xs">{alert.message}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {alert.currentStock}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {alert.reorderLevel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {alert.daysUntilStockout >= 365 ? '365+' : `${alert.daysUntilStockout}d`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {alert.recommendedOrderQty > 0 ? `+${alert.recommendedOrderQty}` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {alert.recommendedOrderQty > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/purchases?productId=${alert.productId}&qty=${alert.recommendedOrderQty}`,
                            )
                          }
                          className="text-xs font-medium text-slate-900 hover:underline whitespace-nowrap"
                        >
                          Create PO
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/forecasting?productId=${alert.productId}`)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden min-w-0">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Fast-Moving Products
              </h3>
            </div>
            <span className="text-xs text-slate-500">Top velocity ({analyticsRange}d)</span>
          </div>
          {fastMovers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              Record sales to identify your highest-velocity SKUs.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">SKU / Name</th>
                    <th className="py-2.5 px-4 text-right">Sold</th>
                    <th className="py-2.5 px-4 text-right">Daily Rate</th>
                    <th className="py-2.5 px-5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {fastMovers.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50">
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {item.sku} · Tier {item.abcClass}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {item.unitsSold30d}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {item.avgDailyDemand.toFixed(1)}/d
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatMoney(item.revenue30d)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden min-w-0">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Slow-Moving & Stagnant Stock
            </h3>
            <span className="text-xs text-slate-500">Review for markdown or hold</span>
          </div>
          {slowMovers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No slow-moving or dead-stock SKUs detected in this period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">SKU / Name</th>
                    <th className="py-2.5 px-4 text-right">On Hand</th>
                    <th className="py-2.5 px-4 text-right">Sold</th>
                    <th className="py-2.5 px-5 text-right">Velocity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {slowMovers.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50">
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {item.sku} · {item.category}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {item.currentStock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {item.unitsSold30d}
                      </td>
                      <td className="py-3 px-5 text-right text-xs font-medium">
                        <span
                          className={
                            item.velocityClass === 'dead' ? 'text-red-700' : 'text-amber-700'
                          }
                        >
                          {item.velocityClass === 'dead' ? 'Dead Stock' : 'Slow Moving'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export { DashboardPage };
