import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PageError, PageLoading } from '../components/PageState';

const TYPE_LABELS = {
  purchase: 'Purchase Receipt',
  sale: 'Outbound Sale',
  adjustment_in: 'Manual Addition',
  adjustment_out: 'Manual Deduction',
  return: 'Customer Return',
};

const PAGE_SIZE = 25;

function MovementsPage() {
  const { movements, products, loadingData, errorMessage, refreshData } = useInventory();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (!q) return true;
      return (
        m.sku.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const ledgerStats = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let balanceMismatches = 0;
    const netByProduct = new Map();

    for (const m of movements) {
      const delta = Number(m.quantityChange) || 0;
      if (delta > 0) totalIn += delta;
      else totalOut += Math.abs(delta);
      if (Number(m.previousStock) + delta !== Number(m.newStock)) {
        balanceMismatches += 1;
      }
      netByProduct.set(m.productId, (netByProduct.get(m.productId) ?? 0) + delta);
    }

    let reconciledProducts = 0;
    for (const p of products) {
      if ((netByProduct.get(p.id) ?? 0) === p.currentStock) {
        reconciledProducts += 1;
      }
    }

    return {
      totalIn,
      totalOut,
      balanceMismatches,
      reconciledProducts,
      totalProducts: products.length,
    };
  }, [movements, products]);

  if (loadingData && movements.length === 0) {
    return <PageLoading cards={3} />;
  }

  if (errorMessage && movements.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Stock Movement Ledger</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Immutable chronological audit log of every purchase receipt, sale deduction, return, and cycle count adjustment.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Ledger Entries</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {movements.length.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {ledgerStats.reconciledProducts}/{ledgerStats.totalProducts} SKUs balanced
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Units Received / Added</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1">
            +{ledgerStats.totalIn.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Units Sold / Deducted</p>
          <p className="font-mono text-xl font-semibold text-red-700 tabular-nums mt-1">
            -{ledgerStats.totalOut.toLocaleString()}
          </p>
        </div>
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

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto max-w-full">
          {[
            ['all', 'All'],
            ['purchase', 'Purchases'],
            ['sale', 'Sales'],
            ['adjustment_in', 'Additions'],
            ['adjustment_out', 'Deductions'],
            ['return', 'Returns'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                typeFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ArrowLeftRight className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No inventory movements logged</p>
            <p className="text-xs text-slate-500">
              Every stock receipt, sale, or adjustment automatically creates an immutable entry here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left border-collapse">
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
                  {paged.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {m.movementDate}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{m.productName}</p>
                        <p className="text-xs font-mono text-slate-500">{m.sku}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {TYPE_LABELS[m.type] || m.type}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          m.quantityChange > 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {m.previousStock} →{' '}
                        <span className="text-slate-900 font-semibold">{m.newStock}</span>
                      </td>
                      <td className="py-3 px-5 text-xs text-slate-600 max-w-xs truncate">
                        {m.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filtered.length > PAGE_SIZE && (
              <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Showing {(page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="font-mono tabular-nums">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export { MovementsPage };
