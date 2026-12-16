import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Edit2, FolderKanban, Plus, Trash2 } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { Modal } from "../components/Modal";
import { PageError, PageLoading } from "../components/PageState";
import { deleteCategory, saveCategory } from "../lib/firestoreService";
const categoryFormSchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  code: z.string().trim().min(2, "Code is required").max(24).regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, hyphens, or underscores only"),
  description: z.string().trim().max(300),
  targetMarginPct: z.number().min(0, "Min 0%").max(100, "Max 100%")
});
function CategoriesPage() {
  const { user, categories, products, loadingData, errorMessage, refreshData, formatMoney } = useInventory();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: "",
      code: "",
      description: "",
      targetMarginPct: 45
    }
  });
  const statsByCategory = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      const key = p.category.toLowerCase();
      const cur = map.get(key) ?? { skuCount: 0, stockValue: 0, avgMargin: 0 };
      const margin = p.sellingPrice > 0 ? (p.sellingPrice - p.costPrice) / p.sellingPrice * 100 : 0;
      cur.avgMargin = (cur.avgMargin * cur.skuCount + margin) / (cur.skuCount + 1);
      cur.skuCount += 1;
      cur.stockValue += p.currentStock * p.costPrice;
      map.set(key, cur);
    }
    return map;
  }, [products]);
  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    reset({ name: "", code: "", description: "", targetMarginPct: 45 });
    setModalOpen(true);
  };
  const openEdit = (cat) => {
    setEditing(cat);
    setFormError(null);
    reset({
      name: cat.name,
      code: cat.code,
      description: cat.description,
      targetMarginPct: cat.targetMarginPct
    });
    setModalOpen(true);
  };
  const onSubmit = async (values) => {
    if (!user) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await saveCategory(user.uid, values, editing?.id);
      setModalOpen(false);
      await refreshData();
    } catch (err) {
      const msg = err?.response?.data?.error || (err instanceof Error ? err.message : "Failed to save category.");
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };
  const handleDelete = async (cat) => {
    if (!user) return;
    setSubmitting(true);
    setPageError(null);
    try {
      await deleteCategory(user.uid, cat);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setSubmitting(false);
    }
  };
  if (loadingData && categories.length === 0) {
    return <PageLoading cards={2} />;
  }
  if (errorMessage && categories.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }
  return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Product Categories</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Organize SKUs by category and benchmark realized gross margin against category targets.
          </p>
        </div>

        <button
    type="button"
    onClick={openCreate}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
  >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {pageError && <PageError message={pageError} />}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {categories.length === 0 ? <div className="p-12 text-center space-y-2">
            <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No categories defined</p>
            <p className="text-xs text-slate-500">
              Create categories to group products, compare margins, and filter valuation reports.
            </p>
          </div> : <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Category / Code</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">SKUs</th>
                  <th className="py-3 px-4 text-right">Stock Value</th>
                  <th className="py-3 px-4 text-right">Target Margin</th>
                  <th className="py-3 px-4 text-right">Actual Avg</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {categories.map((cat) => {
    const st = statsByCategory.get(cat.name.toLowerCase());
    const actual = st ? Math.round(st.avgMargin * 10) / 10 : null;
    const meetsTarget = actual !== null && actual >= cat.targetMarginPct;
    return <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{cat.name}</p>
                        <p className="text-xs font-mono text-slate-500">{cat.code}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {cat.description || "\u2014"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {st?.skuCount ?? 0}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {formatMoney(st?.stockValue ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {cat.targetMarginPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                        {actual === null ? <span className="text-slate-400">—</span> : <span className={meetsTarget ? "text-emerald-700" : "text-amber-700"}>
                            {actual.toFixed(1)}%
                          </span>}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
      type="button"
      onClick={() => openEdit(cat)}
      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
      title="Edit category"
    >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
      type="button"
      onClick={() => handleDelete(cat)}
      disabled={submitting}
      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
      title="Delete category"
    >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>;
  })}
              </tbody>
            </table>
          </div>}
      </div>

      <Modal
    open={modalOpen}
    onClose={() => setModalOpen(false)}
    title={editing ? `Edit ${editing.name}` : "Create Category"}
    subtitle="Validated via Express API and persisted to Firestore."
  >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category Name</label>
              <input
    {...register("name")}
    placeholder="Electrical, Packaging..."
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
              {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Short Code</label>
              <input
    {...register("code")}
    placeholder="ELC, PKG"
    className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-lg"
  />
              {errors.code && <p className="text-xs text-red-600 mt-1">{errors.code.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Gross Margin (%)
            </label>
            <input
    type="number"
    step="0.5"
    {...register("targetMarginPct", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
    rows={2}
    {...register("description")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
    type="button"
    onClick={() => setModalOpen(false)}
    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
  >
              Cancel
            </button>
            <button
    type="submit"
    disabled={submitting}
    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
  >
              {submitting ? "Saving..." : editing ? "Update Category" : "Create Category"}
            </button>
          </div>
        </form>
      </Modal>
    </div>;
}
export {
  CategoriesPage
};
