import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { exportCsvApi } from "../lib/apiClient";
import { triggerCsvDownload } from "../components/Layout";
function ReportsPage() {
  const { products, sales, salesReturns, purchases, analytics, formatMoney } = useInventory();
  const [activeTab, setActiveTab] = useState("valuation");
  const [exporting, setExporting] = useState(false);
  const slowMoving = useMemo(() => {
    return (analytics?.velocityRanking ?? []).filter(
      (v) => v.velocityClass === "slow" || v.velocityClass === "dead"
    );
  }, [analytics]);
  const handleExport = async () => {
    setExporting(true);
    try {
      if (activeTab === "valuation") {
        const headers = ["SKU", "Product", "Category", "On Hand", "Unit Cost", "Cost Valuation", "Retail Value", "Gross Margin %"];
        const rows = products.map((p) => {
          const margin = p.sellingPrice > 0 ? Math.round((p.sellingPrice - p.costPrice) / p.sellingPrice * 100) : 0;
          return [
            p.sku,
            p.name,
            p.category,
            p.currentStock,
            p.costPrice,
            Math.round(p.currentStock * p.costPrice * 100) / 100,
            Math.round(p.currentStock * p.sellingPrice * 100) / 100,
            margin
          ];
        });
        const res = await exportCsvApi({ reportType: "inventory", headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else if (activeTab === "sales") {
        const headers = ["Invoice", "Date", "SKU", "Product", "Customer", "Channel", "Qty", "Revenue", "Profit"];
        const rows = sales.map((s) => [
          s.invoiceNumber,
          s.saleDate,
          s.sku,
          s.productName,
          s.customerName,
          s.channel,
          s.quantity,
          s.totalRevenue,
          s.profit
        ]);
        const res = await exportCsvApi({ reportType: "sales", headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else if (activeTab === "purchases") {
        const headers = ["Order #", "Order Date", "Supplier", "SKU", "Product", "Qty", "Total Cost", "Status"];
        const rows = purchases.map((po) => [
          po.orderNumber,
          po.orderDate,
          po.supplierName,
          po.sku,
          po.productName,
          po.quantity,
          po.totalCost,
          po.status
        ]);
        const res = await exportCsvApi({ reportType: "purchases", headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      } else {
        const headers = ["SKU", "Product", "Category", "On Hand", "Sold (Window)", "Avg Daily", "Velocity", "ABC Tier"];
        const rows = slowMoving.map((v) => [
          v.sku,
          v.productName,
          v.category,
          v.currentStock,
          v.unitsSold30d,
          v.avgDailyDemand,
          v.velocityClass,
          v.abcClass
        ]);
        const res = await exportCsvApi({ reportType: "slow_stock", headers, rows });
        triggerCsvDownload(res.filename, res.csv);
      }
    } finally {
      setExporting(false);
    }
  };
  return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Reports & Exports</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect financial valuation, sales profitability, supplier spend, and slow-moving stock reports.
          </p>
        </div>

        <button
    type="button"
    onClick={handleExport}
    disabled={exporting}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg self-start sm:self-auto whitespace-nowrap disabled:opacity-60"
  >
          <Download className="w-3.5 h-3.5" />
          {exporting ? "Generating CSV..." : "Download Current Report"}
        </button>
      </div>

      {
    /* Report Summary Strip */
  }
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Stock Cost Value</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(analytics?.kpis.inventoryCostValue ?? 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Potential Retail Margin</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1">
            {formatMoney(analytics?.kpis.potentialMargin ?? 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Customer Refunds ({salesReturns.length})</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(salesReturns.reduce((a, b) => a + b.refundAmount, 0))}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Slow / Dead SKUs</p>
          <p className="font-mono text-xl font-semibold text-amber-700 tabular-nums mt-1">
            {slowMoving.length}
          </p>
        </div>
      </div>

      {
    /* Report Selector Tabs */
  }
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
    ["valuation", "Inventory Valuation"],
    ["sales", "Sales & Profitability"],
    ["purchases", "Procurement Spend"],
    ["slow_stock", "Slow & Dead Stock"]
  ].map(([key, label]) => <button
    key={key}
    type="button"
    onClick={() => setActiveTab(key)}
    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${activeTab === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
  >
            {label}
          </button>)}
      </div>

      {
    /* Report Preview Table */
  }
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {activeTab === "valuation" && <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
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
                {products.map((p) => {
    const costVal = p.currentStock * p.costPrice;
    const retailVal = p.currentStock * p.sellingPrice;
    const margin = p.sellingPrice > 0 ? Math.round((p.sellingPrice - p.costPrice) / p.sellingPrice * 100) : 0;
    return <tr key={p.id}>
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
                    </tr>;
  })}
              </tbody>
            </table>
          </div>}

        {activeTab === "sales" && <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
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
                {sales.slice(0, 80).map((s) => <tr key={s.id}>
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
                  </tr>)}
              </tbody>
            </table>
          </div>}

        {activeTab === "purchases" && <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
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
                {purchases.map((po) => <tr key={po.id}>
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
                  </tr>)}
              </tbody>
            </table>
          </div>}

        {activeTab === "slow_stock" && (slowMoving.length === 0 ? <div className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No slow or dead stock flagged</p>
            </div> : <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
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
                  {slowMoving.map((item) => <tr key={item.productId}>
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs font-mono text-slate-500">{item.sku}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{item.currentStock}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{item.unitsSold30d}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{item.avgDailyDemand.toFixed(2)}/d</td>
                      <td className="py-3 px-5 text-xs font-semibold">
                        <span className={item.velocityClass === "dead" ? "text-red-700" : "text-amber-700"}>
                          {item.velocityClass === "dead" ? "Dead Stock" : "Slow Moving"}
                        </span>
                      </td>
                    </tr>)}
                </tbody>
              </table>
            </div>)}
      </div>
    </div>;
}
export {
  ReportsPage
};
