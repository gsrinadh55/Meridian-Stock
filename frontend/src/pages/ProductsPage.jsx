import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import {
  Download,
  Edit2,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Upload
} from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { Modal } from "../components/Modal";
import { triggerCsvDownload } from "../components/Layout";
import { PageError, PageLoading } from "../components/PageState";
import { exportCsvApi } from "../lib/apiClient";
import {
  deleteProduct,
  recordStockAdjustment,
  saveProduct,
  uploadProductImage
} from "../lib/firestoreService";
const productFormSchema = z.object({
  sku: z.string().trim().min(2, "SKU is required").max(64).regex(/^[A-Za-z0-9_-]+$/, "Only letters, numbers, hyphens, and underscores"),
  name: z.string().trim().min(2, "Product name is required").max(160),
  category: z.string().trim().min(2, "Category is required").max(80),
  supplierId: z.string().max(128),
  unit: z.string().trim().min(1, "Unit is required").max(32),
  costPrice: z.number().min(0, "Must be 0 or higher"),
  sellingPrice: z.number().min(0, "Must be 0 or higher"),
  currentStock: z.number().int().min(0, "Must be 0 or higher"),
  reorderLevel: z.number().int().min(0, "Must be 0 or higher"),
  maxStockLevel: z.number().int().min(1, "Must be at least 1"),
  leadTimeDays: z.number().int().min(1).max(365),
  location: z.string().trim().max(80),
  status: z.enum(["active", "discontinued"])
});
const adjustmentFormSchema = z.object({
  type: z.enum(["adjustment_in", "adjustment_out", "return"]),
  quantity: z.number().int().positive("Quantity must be at least 1"),
  reason: z.string().trim().min(2, "Please provide a reason").max(260),
  movementDate: z.string().min(10)
});
function ProductsPage() {
  const { user, products, suppliers, categories: managedCategories, loadingData, errorMessage, refreshData, formatMoney } = useInventory();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [adjustProduct, setAdjustProduct] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      sku: "",
      name: "",
      category: "General",
      supplierId: "",
      unit: "pcs",
      costPrice: 0,
      sellingPrice: 0,
      currentStock: 0,
      reorderLevel: 10,
      maxStockLevel: 100,
      leadTimeDays: 7,
      location: "",
      status: "active"
    }
  });
  const adjustForm = useForm({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: {
      type: "adjustment_in",
      quantity: 1,
      reason: "Physical cycle count reconciliation",
      movementDate: dayjs().format("YYYY-MM-DD")
    }
  });
  const categories = useMemo(() => {
    const set = new Set([
      ...managedCategories.map((c) => c.name),
      ...products.map((p) => p.category)
    ]);
    return Array.from(set).filter(Boolean).sort();
  }, [managedCategories, products]);
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (stockFilter === "low" && p.currentStock > p.reorderLevel) return false;
      if (stockFilter === "overstock" && p.currentStock <= p.maxStockLevel) return false;
      if (stockFilter === "healthy" && (p.currentStock <= p.reorderLevel || p.currentStock > p.maxStockLevel)) {
        return false;
      }
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.supplierName.toLowerCase().includes(q);
    });
  }, [products, search, categoryFilter, stockFilter]);
  const openCreateModal = () => {
    setEditingProduct(null);
    setImageFile(null);
    setFormError(null);
    reset({
      sku: `SKU-${Math.floor(1e3 + Math.random() * 9e3)}`,
      name: "",
      category: categories[0] || "Hardware",
      supplierId: suppliers[0]?.id || "",
      unit: "pcs",
      costPrice: 10,
      sellingPrice: 20,
      currentStock: 25,
      reorderLevel: 10,
      maxStockLevel: 100,
      leadTimeDays: suppliers[0]?.leadTimeDays || 7,
      location: "",
      status: "active"
    });
    setModalOpen(true);
  };
  const openEditModal = (product) => {
    setEditingProduct(product);
    setImageFile(null);
    setFormError(null);
    reset({
      sku: product.sku,
      name: product.name,
      category: product.category,
      supplierId: product.supplierId,
      unit: product.unit,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      currentStock: product.currentStock,
      reorderLevel: product.reorderLevel,
      maxStockLevel: product.maxStockLevel,
      leadTimeDays: product.leadTimeDays,
      location: product.location,
      status: product.status
    });
    setModalOpen(true);
  };
  const onSaveProduct = async (values) => {
    if (!user) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const selectedSupplier = suppliers.find((s) => s.id === values.supplierId);
      let imageUrl = editingProduct?.imageUrl || "";
      if (imageFile) {
        imageUrl = await uploadProductImage(
          user.uid,
          editingProduct?.id || values.sku,
          imageFile
        );
      }
      await saveProduct(
        user.uid,
        {
          sku: values.sku,
          name: values.name,
          category: values.category,
          supplierId: selectedSupplier?.id || "",
          supplierName: selectedSupplier?.name || "",
          unit: values.unit,
          costPrice: values.costPrice,
          sellingPrice: values.sellingPrice,
          currentStock: values.currentStock,
          reorderLevel: values.reorderLevel,
          maxStockLevel: values.maxStockLevel,
          leadTimeDays: values.leadTimeDays,
          location: values.location || "",
          imageUrl,
          status: values.status
        },
        editingProduct?.id
      );
      setModalOpen(false);
      await refreshData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save product.");
    } finally {
      setSubmitting(false);
    }
  };
  const onSubmitAdjustment = async (values) => {
    if (!user || !adjustProduct) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await recordStockAdjustment(user.uid, {
        product: adjustProduct,
        type: values.type,
        quantity: values.quantity,
        reason: values.reason,
        movementDate: values.movementDate
      });
      setAdjustProduct(null);
      await refreshData();
    } catch (err) {
      const msg = err?.response?.data?.error || (err instanceof Error ? err.message : "Adjustment failed.");
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };
  const handleDelete = async (product) => {
    if (!user) return;
    setSubmitting(true);
    setPageError(null);
    try {
      await deleteProduct(user.uid, product);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to delete product.");
    } finally {
      setSubmitting(false);
    }
  };
  const handleExportCsv = async () => {
    setPageError(null);
    try {
      const headers = [
        "SKU",
        "Name",
        "Category",
        "Supplier",
        "Current Stock",
        "Unit",
        "Reorder Level",
        "Max Stock",
        "Cost Price",
        "Selling Price",
        "Stock Value",
        "Location",
        "Status"
      ];
      const rows = filteredProducts.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.supplierName || "Unassigned",
        p.currentStock,
        p.unit,
        p.reorderLevel,
        p.maxStockLevel,
        p.costPrice,
        p.sellingPrice,
        Math.round(p.currentStock * p.costPrice * 100) / 100,
        p.location,
        p.status
      ]);
      const res = await exportCsvApi({ reportType: "inventory", headers, rows });
      triggerCsvDownload(res.filename, res.csv);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to export CSV.");
    }
  };
  if (loadingData && products.length === 0) {
    return <PageLoading cards={3} />;
  }
  if (errorMessage && products.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }
  return <div className="space-y-6">
      {
    /* Page Header */
  }
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Product Catalog</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor stock thresholds, supplier links, pricing margins, and cycle count adjustments.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
    type="button"
    onClick={handleExportCsv}
    disabled={filteredProducts.length === 0}
    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
  >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
    type="button"
    onClick={openCreateModal}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
  >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {
    /* Filter Bar */
  }
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
    type="text"
    value={search}
    onChange={(e) => setSearch(e.target.value)}
    placeholder="Search by SKU, product name, or supplier..."
    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
  />
          </div>

          <select
    value={categoryFilter}
    onChange={(e) => setCategoryFilter(e.target.value)}
    className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-slate-400"
    aria-label="Filter by category"
  >
            <option value="all">All categories</option>
            {categories.map((cat) => <option key={cat} value={cat}>
                {cat}
              </option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto max-w-full">
          {[
    ["all", "All"],
    ["low", "Low Stock"],
    ["overstock", "Overstock"],
    ["healthy", "Healthy"]
  ].map(([key, label]) => <button
    key={key}
    type="button"
    onClick={() => setStockFilter(key)}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${stockFilter === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
  >
              {label}
            </button>)}
        </div>
      </div>

      {pageError && <PageError message={pageError} />}
      {
    /* Product Table */
  }
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredProducts.length === 0 ? <div className="p-12 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No matching products</p>
            <p className="text-xs text-slate-500">
              Add a new SKU or adjust your current filter criteria.
            </p>
          </div> : <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Product / SKU</th>
                  <th className="py-3 px-4">Category & Supplier</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4 text-right">Reorder / Max</th>
                  <th className="py-3 px-4 text-right">Cost / Price</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => {
    const isOut = p.currentStock === 0;
    const isLow = p.currentStock > 0 && p.currentStock <= p.reorderLevel;
    const isOver = p.currentStock > p.maxStockLevel;
    const marginPct = p.sellingPrice > 0 ? Math.round((p.sellingPrice - p.costPrice) / p.sellingPrice * 100) : 0;
    return <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? <img
      src={p.imageUrl}
      alt={p.name}
      referrerPolicy="no-referrer"
      className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
    /> : <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-mono font-semibold text-slate-600 shrink-0">
                              {p.sku.slice(0, 2)}
                            </div>}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[240px]">
                              {p.name}
                            </p>
                            <p className="text-xs text-slate-500 font-mono">
                              {p.sku}
                              {p.location ? ` \xB7 ${p.location}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">{p.category}</p>
                        <p className="text-xs text-slate-500 truncate max-w-[180px]">
                          {p.supplierName || "No supplier"} · {p.leadTimeDays}d lead
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {p.currentStock}{" "}
                        <span className="text-xs font-sans font-normal text-slate-500">
                          {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {p.reorderLevel} / {p.maxStockLevel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <p className="text-slate-900">{formatMoney(p.sellingPrice)}</p>
                        <p className="text-xs text-slate-500">
                          Cost {formatMoney(p.costPrice)} · {marginPct}%
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {isOut ? <span className="text-red-700">Out of Stock</span> : isLow ? <span className="text-amber-700">Low Stock</span> : isOver ? <span className="text-slate-700">Overstocked</span> : <span className="text-emerald-700">In Stock</span>}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
      type="button"
      onClick={() => navigate(`/forecasting?productId=${p.id}`)}
      title="Forecast demand"
      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
    >
                            <TrendingUp className="w-4 h-4" />
                          </button>
                          <button
      type="button"
      onClick={() => {
        setAdjustProduct(p);
        setFormError(null);
        adjustForm.reset({
          type: "adjustment_in",
          quantity: 1,
          reason: "Cycle count adjustment",
          movementDate: dayjs().format("YYYY-MM-DD")
        });
      }}
      title="Adjust stock"
      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
    >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>
                          <button
      type="button"
      onClick={() => openEditModal(p)}
      title="Edit product"
      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
    >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
      type="button"
      onClick={() => handleDelete(p)}
      disabled={submitting}
      title="Delete product"
      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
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

      {
    /* Create / Edit Product Modal */
  }
      <Modal
    open={modalOpen}
    onClose={() => setModalOpen(false)}
    title={editingProduct ? `Edit ${editingProduct.sku}` : "Add New Product"}
    subtitle="Define SKU thresholds, supplier lead times, and pricing."
    maxWidthClass="max-w-2xl"
  >
        <form onSubmit={handleSubmit(onSaveProduct)} className="space-y-4">
          {formError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
              <input
    {...register("sku")}
    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
              {errors.sku && <p className="text-xs text-red-600 mt-1">{errors.sku.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input
    list="meridian-category-options"
    {...register("category")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
              <datalist id="meridian-category-options">
                {categories.map((cat) => <option key={cat} value={cat} />)}
              </datalist>
              {errors.category && <p className="text-xs text-red-600 mt-1">{errors.category.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product Name</label>
            <input
    {...register("name")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
    {...register("supplierId")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-slate-500"
  >
                <option value="">Unassigned</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>
                    {s.name}
                  </option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
              <input
    {...register("unit")}
    placeholder="pcs, box, kg"
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Warehouse Bin
              </label>
              <input
    {...register("location")}
    placeholder="Aisle A-02"
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cost Price</label>
              <input
    type="number"
    step="0.01"
    {...register("costPrice", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price</label>
              <input
    type="number"
    step="0.01"
    {...register("sellingPrice", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Stock</label>
              <input
    type="number"
    {...register("currentStock", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Lead Time (d)</label>
              <input
    type="number"
    {...register("leadTimeDays", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reorder Threshold
              </label>
              <input
    type="number"
    {...register("reorderLevel", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Stock Cap
              </label>
              <input
    type="number"
    {...register("maxStockLevel", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
    {...register("status")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
                <option value="active">Active</option>
                <option value="discontinued">Discontinued</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Product Image (optional, Firebase Storage)
            </label>
            <label className="flex items-center gap-2 px-3 py-2 text-xs text-slate-600 bg-slate-50 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-100">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>{imageFile ? imageFile.name : "Upload PNG, JPEG, or WebP (max 2 MB)"}</span>
              <input
    type="file"
    accept="image/png,image/jpeg,image/webp"
    className="hidden"
    onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
  />
            </label>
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
              {submitting ? "Saving..." : editingProduct ? "Update Product" : "Create Product"}
            </button>
          </div>
        </form>
      </Modal>

      {
    /* Stock Adjustment Modal */
  }
      <Modal
    open={Boolean(adjustProduct)}
    onClose={() => setAdjustProduct(null)}
    title={`Adjust Stock \xB7 ${adjustProduct?.sku ?? ""}`}
    subtitle={adjustProduct ? `${adjustProduct.name} \u2014 Current stock: ${adjustProduct.currentStock} ${adjustProduct.unit}` : ""}
    maxWidthClass="max-w-md"
  >
        <form onSubmit={adjustForm.handleSubmit(onSubmitAdjustment)} className="space-y-4">
          {formError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Adjustment Type
            </label>
            <select
    {...adjustForm.register("type")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
              <option value="adjustment_in">Stock Addition (+)</option>
              <option value="adjustment_out">Stock Deduction / Shrinkage (-)</option>
              <option value="return">Customer Return (+)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
              <input
    type="number"
    {...adjustForm.register("quantity", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
    type="date"
    {...adjustForm.register("movementDate")}
    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
  />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
            <input
    {...adjustForm.register("reason")}
    placeholder="Damaged units, cycle count variance, return..."
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
    type="button"
    onClick={() => setAdjustProduct(null)}
    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
  >
              Cancel
            </button>
            <button
    type="submit"
    disabled={submitting}
    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
  >
              {submitting ? "Applying..." : "Commit Adjustment"}
            </button>
          </div>
        </form>
      </Modal>
    </div>;
}
export {
  ProductsPage
};
