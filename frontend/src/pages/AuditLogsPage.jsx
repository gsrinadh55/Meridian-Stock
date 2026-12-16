import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { Download, ScrollText, Search } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { exportCsvApi } from "../lib/apiClient";
import { triggerCsvDownload } from "../components/Layout";
import { PageError, PageLoading } from "../components/PageState";
const MODULES = [
  "all",
  "products",
  "categories",
  "suppliers",
  "purchases",
  "sales",
  "returns",
  "inventory",
  "forecasting",
  "team",
  "settings"
];
function AuditLogsPage() {
  const { auditLogs, loadingData, errorMessage, refreshData } = useInventory();
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [exportError, setExportError] = useState(null);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (moduleFilter !== "all" && log.module !== moduleFilter) return false;
      if (!q) return true;
      return log.summary.toLowerCase().includes(q) || log.action.toLowerCase().includes(q) || log.actorEmail.toLowerCase().includes(q);
    });
  }, [auditLogs, search, moduleFilter]);
  const handleExport = async () => {
    setExportError(null);
    try {
      const headers = ["Timestamp", "Actor", "Role", "Module", "Action", "Entity ID", "Summary"];
      const rows = filtered.map((l) => [
        l.createdAt ?? "",
        l.actorEmail,
        l.actorRole,
        l.module,
        l.action,
        l.entityId,
        l.summary
      ]);
      const res = await exportCsvApi({ reportType: "audit_logs", headers, rows });
      triggerCsvDownload(res.filename, res.csv);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Failed to export audit logs.");
    }
  };
  if (loadingData && auditLogs.length === 0) {
    return <PageLoading cards={2} />;
  }
  if (errorMessage && auditLogs.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }
  return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">System Audit Logs</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Append-only compliance ledger tracking catalog updates, stock changes, returns, purchases, and team role changes.
          </p>
        </div>

        <button
    type="button"
    onClick={handleExport}
    disabled={filtered.length === 0}
    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg self-start sm:self-auto whitespace-nowrap disabled:opacity-50"
  >
          <Download className="w-3.5 h-3.5" />
          Export Audit CSV
        </button>
      </div>

      {exportError && <PageError message={exportError} />}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
    type="text"
    value={search}
    onChange={(e) => setSearch(e.target.value)}
    placeholder="Search summary, action, or actor email..."
    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
  />
        </div>

        <select
    value={moduleFilter}
    onChange={(e) => setModuleFilter(e.target.value)}
    className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 capitalize"
    aria-label="Filter by module"
  >
          {MODULES.map((m) => <option key={m} value={m}>
              {m === "all" ? "All modules" : m}
            </option>)}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? <div className="p-12 text-center space-y-2">
            <ScrollText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No audit entries yet</p>
            <p className="text-xs text-slate-500">
              Workspace mutations are automatically recorded here for compliance review.
            </p>
          </div> : <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Module / Action</th>
                  <th className="py-3 px-5">Event Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((log) => <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {log.createdAt ? dayjs(log.createdAt).format("YYYY-MM-DD HH:mm") : "\u2014"}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs font-medium text-slate-900">{log.actorEmail}</p>
                      <p className="text-xs text-slate-500 capitalize">{log.actorRole}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-xs font-semibold text-slate-900 capitalize">{log.module}</p>
                      <p className="text-xs font-mono text-slate-500">{log.action}</p>
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-700">{log.summary}</td>
                  </tr>)}
              </tbody>
            </table>
          </div>}
      </div>
    </div>;
}
export {
  AuditLogsPage
};
