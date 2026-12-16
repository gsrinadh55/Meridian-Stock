import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { exportCsvApi } from '../lib/apiClient';
import { triggerCsvDownload } from '../components/Layout';
import { PageError, PageLoading } from '../components/PageState';
import { round2 } from '../../../shared/math.js';

const SALES_PAGE_SIZE = 20;

function ReportsPage() {
  const {
    products,
    sales,
    salesReturns,
    purchases,
    analytics,
    loadingData,
    errorMessage,
    refreshData,
    formatMoney,
  } = useInventory();
  const [activeTab, setActiveTab] = useState('valuation');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [salesPage, setSalesPage] = useState(1);

  // Use identical active product source for summary cards, category breakdown, and valuation table
  const activeProducts = useMemo(
    () => products.filter((p) => p.status !== 'discontinued'),
    [products],
  );

  const valuationTotals = useMemo(() => {
    const costValue = round2(
      activeProducts.reduce(
        (acc, p) => acc + (Number(p.currentStock) || 0) * (Number(p.costPrice) || 0),
        0,
      ),
    );
    const retailValue = round2(
      activeProducts.reduce(
        (acc, p) => acc + (Number(p.currentStock) || 0) * (Number(p.sellingPrice) || 0),
        0,
      ),
    );
    const units = activeProducts.reduce((acc, p) => acc + (Number(p.currentStock) || 0), 0);
    return {
      skuCount: activeProducts.length,
      units,
      costValue,
      retailValue,
      potentialMargin: round2(retailValue - costValue),
    };
  }, [activeProducts]);

  const categoryTotals = useMemo(() => {
    const map = new Map();
    for (const p of activeProducts) {
      const cat = p.category || 'Uncategorized';
      const cur = map.get(cat) ?? {
        category: cat,
        skuCount: 0,
        units: 0,
        costValue: 0,
        retailValue: 0,
      };
      cur.skuCount += 1;
      cur.units += Number(p.currentStock) || 0;
      cur.costValue = round2(
        cur.costValue + (Number(p.currentStock) || 0) * (Number(p.costPrice) || 0),
      );
      cur.retailValue = round2(
        cur.retailValue + (Number(p.currentStock) || 0) * (Number(p.sellingPrice) || 0),
      );
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.costValue - a.costValue);
  }, [activeProducts]);

  const slowMoving = useMemo(() => {
    return (analytics?.velocityRanking ?? []).filter(
      (v) => v.velocityClass === 'slow' || v.velocityClass === 'dead',
    );
  }, [analytics]);

  const totalSalesPages = Math.max(1, Math.ceil(sales.length / SALES_PAGE_SIZE));
  useEffect(() => {
    if (salesPage > totalSalesPages) setSalesPage(totalSalesPages);
  }, [salesPage, totalSalesPages]);

  const pagedSales = useMemo(() => {
    const start = (salesPage - 1) * SALES_PAGE_SIZE;
    return sales.slice(start, start + SALES_PAGE_SIZE);
  }, [sales, salesPage]);

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      if (activeTab === 'valuation') {
        const headers = [
          'SKU',
          'Product',
          'Category',
          'On Hand',
          'Unit Cost',
          'Cost Valuation',
          'Retail Value',
          'Gross Margin %',
        ];
        const rows = activeProducts.map((p) => {
          const margin =
            p.sellingPrice > 0
              ? Math.round(((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100)
              : 0;
          return [
            p.sku,
            p.name,
            p.category,
            p.currentStock,
            p.costPrice,
            round2(p.currentStock * p.costPrice),
            round2(p.currentStock * p.sellingPrice),
            margin,
          ];
        });
        const res = await exportCsvApi({ reportType: 'inventory', headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else if (activeTab === 'sales') {
        const headers = [
          'Invoice',
          'Date',
          'SKU',
          'Product',
          'Customer',
          'Channel',
          'Qty',
          'Revenue',
          'Profit',
        ];
        const rows = sales.map((s) => [
          s.invoiceNumber,
          s.saleDate,
          s.sku,
          s.productName,
          s.customerName,
          s.channel,
          s.quantity,
          s.totalRevenue,
          s.profit,
        ]);
        const res = await exportCsvApi({ reportType: 'sales', headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else if (activeTab === 'purchases') {
        const headers = [
          'Order #',
          'Order Date',
          'Supplier',
          'SKU',
          'Product',
          'Qty',
          'Total Cost',
          'Status',
        ];
        const rows = purchases.map((po) => [
          po.orderNumber,
          po.orderDate,
          po.supplierName,
          po.sku,
          po.productName,
          po.quantity,
          po.totalCost,
          po.status,
        ]);
        const res = await exportCsvApi({ reportType: 'purchases', headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else {
        const headers = [
          'SKU',
          'Product',
          'Category',
          'On Hand',
          'Sold (Window)',
          'Avg Daily',
          'Velocity',
          'ABC Tier',
        ];
        const rows = slowMoving.map((v) => [
          v.sku,
          v.productName,
          v.category,
          v.currentStock,
          v.unitsSold30d,
          v.avgDailyDemand,
          v.velocityClass,
          v.abcClass,
        ]);
        const res = await exportCsvApi({ reportType: 'slow_stock', headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV report.');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Reports & Exports</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect financial valuation across {valuationTotals.skuCount} active SKUs, sales profitability, supplier spend, and slow-moving stock.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting || products.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg self-start sm:self-auto whitespace-nowrap disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          {exporting ? 'Generating CSV...' : 'Download Current Report'}
        </button>
      </div>

      {exportError && <PageError message={exportError} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">
            Total Stock Cost Value ({valuationTotals.skuCount} SKUs)
          </p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(valuationTotals.costValue)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {valuationTotals.units.toLocaleString()} units on hand
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Potential Retail Margin</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1">
            {formatMoney(valuationTotals.potentialMargin)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            Retail {formatMoney(valuationTotals.retailValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Customer Refunds ({salesReturns.length})</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(salesReturns.reduce((a, b) => a + (Number(b.refundAmount) || 0), 0))}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Slow / Dead SKUs</p>
          <p className="font-mono text-xl font-semibold text-amber-700 tabular-nums mt-1">
            {slowMoving.length}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full">
        {[
          ['valuation', 'Inventory Valuation'],
          ['sales', 'Sales & Profitability'],
          ['purchases', 'Procurement Spend'],
          ['slow_stock', 'Slow & Dead Stock'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === key
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'valuation' && categoryTotals.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Category Valuation Breakdown
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {valuationTotals.skuCount} SKUs · {formatMoney(valuationTotals.costValue)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Category</th>
                  <th className="py-2.5 px-4 text-right">SKUs</th>
                  <th className="py-2.5 px-4 text-right">Units</th>
                  <th className="py-2.5 px-4 text-right">Cost Value</th>
                  <th className="py-2.5 px-5 text-right">Retail Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {categoryTotals.map((cat) => (
                  <tr key={cat.category} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-5 font-medium text-slate-900">{cat.category}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cat.skuCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cat.units.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatMoney(cat.costValue)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-700">
                      {formatMoney(cat.retailValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                  <td className="py-3 px-5">Total Active Inventory</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {valuationTotals.skuCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {valuationTotals.units.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatMoney(valuationTotals.costValue)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">
                    {formatMoney(valuationTotals.retailValue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {activeTab === 'valuation' &&
          (activeProducts.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No active SKUs to value</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">SKU / Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">On Hand</th>
                    <th className="py-3 px-4 text-right">Cost Value</th>
                    <th className="py-3 px-4 text-right">Retail Value</th>
                    <th className="py-3 px-5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeProducts.map((p) => {
                    const costVal = round2((Number(p.currentStock) || 0) * (Number(p.costPrice) || 0));
                    const retailVal = round2(
                      (Number(p.currentStock) || 0) * (Number(p.sellingPrice) || 0),
                    );
                    const margin =
                      p.sellingPrice > 0
                        ? Math.round(((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100)
                        : 0;
                    return (
                      <tr key={p.id}>
                        <td className="py-3 px-5">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="text-xs font-mono text-slate-500">{p.sku}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{p.category}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                          {p.currentStock}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                          {formatMoney(costVal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatMoney(retailVal)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                          {margin}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                    <td className="py-3 px-5" colSpan={2}>
                      Total ({valuationTotals.skuCount} SKUs)
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {valuationTotals.units.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatMoney(valuationTotals.costValue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatMoney(valuationTotals.retailValue)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-emerald-700">
                      {valuationTotals.retailValue > 0
                        ? `${Math.round(
                            (valuationTotals.potentialMargin / valuationTotals.retailValue) * 100,
                          )}%`
                        : '0%'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}

        {activeTab === 'sales' &&
          (sales.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No sales records yet</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Invoice / Date</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Channel</th>
                      <th className="py-3 px-4 text-right">Qty</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                      <th className="py-3 px-5 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {pagedSales.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-5 font-mono text-xs text-slate-700">
                          {s.invoiceNumber} · {s.saleDate}
                        </td>
                        <td className="py-3 px-4 text-slate-900">{s.productName}</td>
                        <td className="py-3 px-4 text-xs capitalize text-slate-600">{s.channel}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{s.quantity}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                          {formatMoney(s.totalRevenue)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-emerald-700">
                          {formatMoney(s.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {sales.length > SALES_PAGE_SIZE && (
                <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    Showing {(salesPage - 1) * SALES_PAGE_SIZE + 1}–
                    {Math.min(salesPage * SALES_PAGE_SIZE, sales.length)} of {sales.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSalesPage((p) => Math.max(1, p - 1))}
                      disabled={salesPage === 1}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <span className="font-mono tabular-nums">
                      {salesPage} / {totalSalesPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSalesPage((p) => Math.min(totalSalesPages, p + 1))}
                      disabled={salesPage === totalSalesPages}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ))}

        {activeTab === 'purchases' &&
          (purchases.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No purchase orders recorded</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">PO # / Date</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Total Spend</th>
                    <th className="py-3 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {purchases.map((po) => (
                    <tr key={po.id}>
                      <td className="py-3 px-5 font-mono text-xs text-slate-700">
                        {po.orderNumber} · {po.orderDate}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{po.supplierName}</td>
                      <td className="py-3 px-4 text-slate-900">{po.productName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{po.quantity}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                        {formatMoney(po.totalCost)}
                      </td>
                      <td className="py-3 px-5 text-xs capitalize font-medium text-slate-700">
                        {po.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {activeTab === 'slow_stock' &&
          (slowMoving.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No slow or dead stock flagged</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">SKU / Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">On Hand</th>
                    <th className="py-3 px-4 text-right">Units Sold</th>
                    <th className="py-3 px-4 text-right">Avg Daily</th>
                    <th className="py-3 px-5">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {slowMoving.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs font-mono text-slate-500">{item.sku}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {item.currentStock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {item.unitsSold30d}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {item.avgDailyDemand.toFixed(2)}/d
                      </td>
                      <td className="py-3 px-5 text-xs font-semibold">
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
          ))}
      </div>
    </div>
  );
}

export { ReportsPage };
