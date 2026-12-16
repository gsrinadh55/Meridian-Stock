import { useMemo, useState } from "react";
import { ArrowLeftRight, Search } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
const TYPE_LABELS = {
  purchase: "Purchase Receipt",
  sale: "Outbound Sale",
  adjustment_in: "Manual Addition",
  adjustment_out: "Manual Deduction",
  return: "Customer Return"
};
function MovementsPage() {
  const { movements } = useInventory();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== "all" && m.type !== typeFilter) return false;
      if (!q) return true;
      return m.sku.toLowerCase().includes(q) || m.productName.toLowerCase().includes(q) || m.reason.toLowerCase().includes(q);
    });
  }, [movements, search, typeFilter]);
  return <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Stock Movement Ledger</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Immutable chronological audit log of every purchase receipt, sale deduction, and cycle count adjustment.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
    type="text"
    value={search}
    onChange={(e) => setSearch(e.target.value)}
    placeholder="Filter by SKU, product, or reason..."
    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
  />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          {[
    ["all", "All"],
    ["purchase", "Purchases"],
    ["sale", "Sales"],
    ["adjustment_in", "Additions"],
    ["adjustment_out", "Deductions"],
    ["return", "Returns"]
  ].map(([key, label]) => <button
    key={key}
    type="button"
    onClick={() => setTypeFilter(key)}
    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${typeFilter === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
  >
              {label}
            </button>)}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? <div className="p-12 text-center space-y-2">
            <ArrowLeftRight className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No inventory movements logged</p>
            <p className="text-xs text-slate-500">
              Every stock receipt, sale, or adjustment automatically creates an immutable entry here.
            </p>
          </div> : <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Product / SKU</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4 text-right">Delta</th>
                  <th className="py-3 px-4 text-right">Stock Balance</th>
                  <th className="py-3 px-5">Reason / Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.slice(0, 150).map((m) => <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {m.movementDate}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{m.productName}</p>
                      <p className="text-xs font-mono text-slate-500">{m.sku}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {TYPE_LABELS[m.type]}
                    </td>
                    <td
    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${m.quantityChange > 0 ? "text-emerald-700" : "text-red-700"}`}
  >
                      {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {m.previousStock} → <span className="text-slate-900 font-semibold">{m.newStock}</span>
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-600 max-w-xs truncate">
                      {m.reason}
                    </td>
                  </tr>)}
              </tbody>
            </table>
          </div>}
      </div>
    </div>;
}
export {
  MovementsPage
};
