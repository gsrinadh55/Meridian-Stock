import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BookmarkCheck,
  Download,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { exportCsvApi, fetchPortfolioForecast } from '../lib/apiClient';
import { saveForecastSnapshot } from '../lib/firestoreService';
import { triggerCsvDownload } from '../components/Layout';
import { PageError, PageLoading } from '../components/PageState';

const METHOD_LABELS = {
  ensemble: 'Ensemble Blend (WMA + SES + Trend)',
  moving_average: 'Simple Moving Average (SMA)',
  weighted_moving_average: 'Weighted Moving Average (WMA)',
  exponential_smoothing: 'Exponential Smoothing (SES)',
  linear_trend: 'Linear Trend Regression (OLS)',
};

function ForecastingPage() {
  const {
    user,
    products,
    sales,
    forecastSnapshots,
    loadingData,
    errorMessage,
    refreshData,
    formatMoney,
  } = useInventory();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [method, setMethod] = useState('ensemble');
  const [horizonDays, setHorizonDays] = useState(30);
  const [historyDays, setHistoryDays] = useState(60);
  const [selectedProductId, setSelectedProductId] = useState(
    searchParams.get('productId') || '',
  );
  const [loading, setLoading] = useState(false);
  const [forecastError, setForecastError] = useState(null);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savedBanner, setSavedBanner] = useState(null);
  const [forecasts, setForecasts] = useState([]);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    const paramId = searchParams.get('productId');
    if (paramId) setSelectedProductId(paramId);
  }, [searchParams]);

  const loadForecasts = useCallback(async () => {
    if (!user || products.length === 0) {
      setForecasts([]);
      setSummary(null);
      return;
    }
    setLoading(true);
    setForecastError(null);
    try {
      const res = await fetchPortfolioForecast({
        products,
        sales,
        method,
        horizonDays,
        historyDays,
      });
      setForecasts(res.forecasts ?? []);
      setSummary(res.summary ?? null);
      setSelectedProductId((prev) => {
        if (prev && res.forecasts?.some((f) => f.productId === prev)) return prev;
        return res.forecasts?.[0]?.productId || '';
      });
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Failed to compute demand forecasts.');
    } finally {
      setLoading(false);
    }
  }, [user, products, sales, method, horizonDays, historyDays]);

  useEffect(() => {
    loadForecasts();
  }, [loadForecasts]);

  const activeForecast = useMemo(
    () => forecasts.find((f) => f.productId === selectedProductId) ?? forecasts[0] ?? null,
    [forecasts, selectedProductId],
  );

  const handleSaveSnapshot = async () => {
    if (!user || !activeForecast) return;
    setSavingSnapshot(true);
    setSavedBanner(null);
    setForecastError(null);
    try {
      await saveForecastSnapshot(user.uid, activeForecast, method);
      await refreshData();
      setSavedBanner(`Saved ${horizonDays}-day forecast snapshot for ${activeForecast.sku}.`);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Failed to save forecast snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleExportReorderPlan = async () => {
    if (forecasts.length === 0) return;
    setExporting(true);
    setForecastError(null);
    try {
      const headers = [
        'SKU',
        'Product',
        'Supplier',
        'Current Stock',
        'Lead Time (d)',
        'Avg Daily Demand',
        `Projected Demand (${horizonDays}d)`,
        'Safety Stock',
        'Dynamic Reorder Point',
        'EOQ',
        'Recommended Order Qty',
        'Estimated Cost',
        'Days Until Stockout',
        'Stockout Date',
        'Risk Level',
        'Velocity',
        'Confidence %',
      ];
      const rows = forecasts.map((f) => [
        f.sku,
        f.productName,
        f.supplierName || 'Unassigned',
        f.currentStock,
        f.leadTimeDays,
        f.avgDailyDemand,
        f.predictedTotalDemand,
        f.safetyStock,
        f.dynamicReorderPoint,
        f.economicOrderQty,
        f.recommendedReorderQty,
        f.estimatedOrderCost,
        f.hasSufficientData ? (f.daysUntilStockout >= 365 ? '365+' : f.daysUntilStockout) : 'N/A',
        f.stockoutDate || 'None in window',
        f.hasSufficientData ? f.riskLevel : 'insufficient_data',
        f.velocityClass,
        f.hasSufficientData ? f.confidenceScore : 0,
      ]);
      const res = await exportCsvApi({ reportType: 'reorder_plan', headers, rows });
      triggerCsvDownload(res.filename, res.csv);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Failed to export reorder plan CSV.');
    } finally {
      setExporting(false);
    }
  };

  if (loadingData && products.length === 0) {
    return <PageLoading cards={4} />;
  }

  if (errorMessage && products.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  if (products.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No products available for forecasting
        </h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Add products and record historical sales (or load the sample dataset from Overview) to run statistical demand projections.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
        >
          Go to Overview
        </button>
      </div>
    );
  }

  if (loading && forecasts.length === 0) {
    return <PageLoading cards={4} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Statistical Demand Forecasting & Reorder Planner
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Time-series modeling computing safety stock, dynamic reorder thresholds, and stockout horizons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-500 max-w-full"
            aria-label="Forecasting model"
          >
            {Object.entries(METHOD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {[14, 30, 60, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizonDays(d)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  horizonDays === d
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                +{d}d
              </button>
            ))}
          </div>

          <select
            value={historyDays}
            onChange={(e) => setHistoryDays(Number(e.target.value))}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
            aria-label="Historical lookback window"
          >
            <option value={30}>30d history</option>
            <option value={60}>60d history</option>
            <option value={90}>90d history</option>
          </select>

          <button
            type="button"
            onClick={handleExportReorderPlan}
            disabled={forecasts.length === 0 || exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Export Plan'}
          </button>
        </div>
      </div>

      {forecastError && <PageError message={forecastError} onRetry={loadForecasts} />}

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Projected Demand ({horizonDays}d)
            </p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
              {summary.totalPredictedDemand.toLocaleString()}
              <span className="text-sm font-sans font-normal text-slate-500"> units</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Across {forecasts.length - summary.insufficientDataCount} modeled SKUs
              {summary.insufficientDataCount > 0
                ? ` · ${summary.insufficientDataCount} low-data`
                : ''}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Recommended Replenishment</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
              {summary.totalRecommendedOrderUnits.toLocaleString()}
              <span className="text-sm font-sans font-normal text-slate-500"> units</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
              Est. PO spend {formatMoney(summary.totalEstimatedProcurementCost)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Shortage Risk SKUs</p>
            <p className="font-mono text-2xl font-semibold text-red-700 tabular-nums mt-1.5">
              {summary.criticalSkuCount}
              <span className="text-sm font-sans font-normal text-slate-500"> critical</span>
            </p>
            <p className="text-xs text-amber-700 font-medium mt-1.5 tabular-nums">
              {summary.warningSkuCount} approaching reorder threshold
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Overstock Exposure</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
              {summary.overstockSkuCount}
              <span className="text-sm font-sans font-normal text-slate-500"> SKUs</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">Hold purchasing on excess stock</p>
          </div>
        </div>
      )}

      {savedBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{savedBanner}</span>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeForecast && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
              <select
                value={activeForecast.productId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setSearchParams({ productId: e.target.value });
                }}
                className="px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-900 w-full sm:w-auto sm:min-w-[260px]"
                aria-label="Select product to forecast"
              >
                {forecasts.map((f) => (
                  <option key={f.productId} value={f.productId}>
                    {f.sku} — {f.productName}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>Tier {activeForecast.abcClass}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{activeForecast.velocityClass} velocity</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Lead {activeForecast.leadTimeDays}d
                </span>
                <span aria-hidden="true">·</span>
                {activeForecast.hasSufficientData ? (
                  <span className="font-mono tabular-nums">
                    {activeForecast.confidenceScore}% model confidence
                  </span>
                ) : (
                  <span className="font-medium text-amber-700 font-mono tabular-nums">
                    {activeForecast.activeSaleDays}/3 active sale days
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                disabled={savingSnapshot || !activeForecast.hasSufficientData}
                title={
                  !activeForecast.hasSufficientData
                    ? 'At least 3 distinct sale days are required before saving a forecast snapshot.'
                    : 'Save forecast snapshot'
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap disabled:opacity-50"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                {savingSnapshot ? 'Saving...' : 'Save Snapshot'}
              </button>
              {activeForecast.hasSufficientData && activeForecast.recommendedReorderQty > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/purchases?productId=${activeForecast.productId}&qty=${activeForecast.recommendedReorderQty}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Order +{activeForecast.recommendedReorderQty} Units
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-6">
            {!activeForecast.hasSufficientData ? (
              <div className="space-y-6">
                <div className="p-4 sm:p-5 bg-amber-50/70 border border-amber-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-amber-900">
                        Low Historical Sales Data ({activeForecast.activeSaleDays} of 3 active sale days)
                      </p>
                      <p className="text-xs text-amber-800 leading-relaxed max-w-2xl">
                        {activeForecast.insufficientDataReason}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/sales')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap self-start md:self-auto shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Record Sales
                  </button>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <div className="xl:col-span-7 min-w-0">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Recorded Historical Sales ({historyDays}-Day Lookback)
                      </h3>
                      <span className="text-xs text-slate-500">
                        Forecast curve paused until 3+ sale days exist
                      </span>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={activeForecast.series.filter((p) => p.actual !== null)}
                          margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            minTickGap={22}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={false}
                            allowDecimals={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#ffffff',
                              borderColor: '#e2e8f0',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Bar
                            dataKey="actual"
                            name="Actual Units Sold"
                            fill="#64748b"
                            radius={[2, 2, 0, 0]}
                            barSize={10}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="xl:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Why Forecasting Is Paused for {activeForecast.sku}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Statistical models require multi-day sales variance to estimate safety stock, stockout dates, and confidence bands reliably.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200 text-xs">
                      <div>
                        <p className="text-slate-500">Current On Hand</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                          {activeForecast.currentStock}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Static Reorder Level</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                          {activeForecast.reorderLevel}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Active Sale Days</p>
                        <p className="font-mono text-sm font-semibold text-amber-700 tabular-nums mt-0.5">
                          {activeForecast.activeSaleDays} / 3 min
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Supplier Lead Time</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                          {activeForecast.leadTimeDays}d
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={
                          activeForecast.riskLevel === 'critical'
                            ? 'text-red-700'
                            : activeForecast.riskLevel === 'warning'
                              ? 'text-amber-700'
                              : activeForecast.riskLevel === 'overstock'
                                ? 'text-slate-700'
                                : 'text-emerald-700'
                        }
                      >
                        {activeForecast.riskLevel === 'critical'
                          ? 'Critical Replenishment Risk'
                          : activeForecast.riskLevel === 'warning'
                            ? 'Approaching Reorder Point'
                            : activeForecast.riskLevel === 'overstock'
                              ? 'Overstocked Position'
                              : 'Balanced Inventory'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-600 font-mono tabular-nums">
                        {activeForecast.trendDirection === 'rising' ? (
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                        ) : activeForecast.trendDirection === 'declining' ? (
                          <TrendingDown className="w-3.5 h-3.5 text-amber-700" />
                        ) : null}
                        {activeForecast.trendPercent >= 0 ? '+' : ''}
                        {activeForecast.trendPercent}% demand trend
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{activeForecast.recommendation}</p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 shrink-0 text-left sm:text-right">
                    <div>
                      <p className="text-xs text-slate-500">Lead Time</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activeForecast.leadTimeDays}d
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Avg Daily</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activeForecast.avgDailyDemand.toFixed(2)}/d
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Safety Stock</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activeForecast.safetyStock}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Dynamic ROP</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activeForecast.dynamicReorderPoint}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Confidence</p>
                      <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                        {activeForecast.confidenceScore}%
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 xl:grid-cols-12 gap-6 ${loading ? 'opacity-60' : ''}`}
                >
                  <div className="xl:col-span-7 min-w-0">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Historical Sales vs. {horizonDays}-Day Demand Forecast
                      </h3>
                      <span className="text-xs text-slate-500">
                        Bars: actual · Line: forecast · Band: 85% interval
                      </span>
                    </div>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={activeForecast.series}
                          margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            minTickGap={22}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#ffffff',
                              borderColor: '#e2e8f0',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="upperBound"
                            name="Upper 85%"
                            stroke="none"
                            fill="#0f172a"
                            fillOpacity={0.07}
                          />
                          <Bar
                            dataKey="actual"
                            name="Actual Units"
                            fill="#94a3b8"
                            radius={[2, 2, 0, 0]}
                            barSize={8}
                          />
                          <Line
                            type="monotone"
                            dataKey="forecast"
                            name="Forecast Units"
                            stroke="#0f172a"
                            strokeWidth={2.25}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="lowerBound"
                            name="Lower 85%"
                            stroke="#94a3b8"
                            strokeDasharray="4 4"
                            strokeWidth={1}
                            dot={false}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="xl:col-span-5 min-w-0">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Projected Stock Depletion Curve
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {activeForecast.stockoutDate
                          ? `Est. stockout ${activeForecast.stockoutDate}`
                          : 'No stockout in window'}
                      </span>
                    </div>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={activeForecast.series.filter((p) => p.projectedStock !== null)}
                          margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            minTickGap={22}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#ffffff',
                              borderColor: '#e2e8f0',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <ReferenceLine
                            y={activeForecast.dynamicReorderPoint}
                            stroke="#d97706"
                            strokeDasharray="4 4"
                            label={{
                              value: `ROP ${activeForecast.dynamicReorderPoint}`,
                              position: 'insideTopRight',
                              fill: '#b45309',
                              fontSize: 11,
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="projectedStock"
                            name="Projected Stock"
                            stroke={
                              activeForecast.riskLevel === 'critical'
                                ? '#dc2626'
                                : activeForecast.riskLevel === 'warning'
                                  ? '#d97706'
                                  : '#16a34a'
                            }
                            fill={
                              activeForecast.riskLevel === 'critical'
                                ? '#dc2626'
                                : activeForecast.riskLevel === 'warning'
                                  ? '#d97706'
                                  : '#16a34a'
                            }
                            fillOpacity={0.12}
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Portfolio Demand & Purchasing Matrix ({horizonDays}-Day Horizon)
          </h3>
          <span className="text-xs text-slate-500">Click any row to inspect forecast curves</span>
        </div>
        {forecasts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No active SKUs found for demand forecasting.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Product / SKU</th>
                  <th className="py-3 px-3 text-right">On Hand</th>
                  <th className="py-3 px-3 text-right">Lead</th>
                  <th className="py-3 px-3 text-right">Safety</th>
                  <th className="py-3 px-3 text-right">Reorder Pt</th>
                  <th className="py-3 px-3 text-right">Forecast ({horizonDays}d)</th>
                  <th className="py-3 px-3 text-right">Stockout Date</th>
                  <th className="py-3 px-3 text-right">Order Qty</th>
                  <th className="py-3 px-3 text-right">Est. Cost</th>
                  <th className="py-3 px-3 text-right">Confidence</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {forecasts.map((item) => {
                  const isSelected = activeForecast?.productId === item.productId;
                  return (
                    <tr
                      key={item.productId}
                      onClick={() => {
                        setSelectedProductId(item.productId);
                        setSearchParams({ productId: item.productId });
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {item.sku} · Tier {item.abcClass} · {item.velocityClass}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                        {item.currentStock}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.leadTimeDays}d
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.hasSufficientData ? item.safetyStock : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.dynamicReorderPoint}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {item.hasSufficientData ? (
                          <div>
                            <span>{item.predictedTotalDemand}</span>
                            <span className="block text-[11px] text-slate-500 font-normal">
                              {item.avgDailyDemand.toFixed(1)}/d
                            </span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {!item.hasSufficientData
                          ? '—'
                          : item.stockoutDate
                            ? `${item.stockoutDate} (${item.daysUntilStockout}d)`
                            : '365+ d'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {item.recommendedReorderQty > 0 ? `+${item.recommendedReorderQty}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.estimatedOrderCost > 0 ? formatMoney(item.estimatedOrderCost) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.hasSufficientData ? `${item.confidenceScore}%` : '—'}
                      </td>
                      <td className="py-3 px-5 text-xs font-semibold whitespace-nowrap">
                        {!item.hasSufficientData ? (
                          <span className="text-amber-700">
                            Low Data ({item.activeSaleDays}/3d)
                          </span>
                        ) : (
                          <span
                            className={
                              item.riskLevel === 'critical'
                                ? 'text-red-700'
                                : item.riskLevel === 'warning'
                                  ? 'text-amber-700'
                                  : item.riskLevel === 'overstock'
                                    ? 'text-slate-600'
                                    : 'text-emerald-700'
                            }
                          >
                            {item.riskLevel === 'critical'
                              ? 'Critical'
                              : item.riskLevel === 'warning'
                                ? 'Reorder Soon'
                                : item.riskLevel === 'overstock'
                                  ? 'Overstock'
                                  : 'Healthy'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {forecastSnapshots.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Saved Forecast Snapshots
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Date</th>
                  <th className="py-2.5 px-4">SKU / Product</th>
                  <th className="py-2.5 px-4">Model</th>
                  <th className="py-2.5 px-4 text-right">Horizon</th>
                  <th className="py-2.5 px-4 text-right">Predicted Units</th>
                  <th className="py-2.5 px-5 text-right">Reorder Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {forecastSnapshots.slice(0, 10).map((snap) => (
                  <tr key={snap.id}>
                    <td className="py-2.5 px-5 font-mono text-xs text-slate-600">
                      {snap.generatedDate}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-slate-900">{snap.productName}</span>{' '}
                      <span className="text-xs font-mono text-slate-500">{snap.sku}</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 capitalize">
                      {snap.method.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                      {snap.horizonDays}d
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {snap.predictedTotalDemand}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {snap.recommendedReorderQty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export { ForecastingPage };
