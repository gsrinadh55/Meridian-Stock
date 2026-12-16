import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import dayjs from "dayjs";
import { CheckCircle2, Download, Plus, Truck, XCircle } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { Modal } from "../components/Modal";
import { triggerCsvDownload } from "../components/Layout";
import { PageError, PageLoading } from "../components/PageState";
import { exportCsvApi } from "../lib/apiClient";
import {
  cancelPurchaseOrder,
  receivePurchaseOrder,
  recordPurchaseTransaction
} from "../lib/firestoreService";
const purchaseFormSchema = z.object({
  productId: z.string().min(1, "Select a product"),
  supplierId: z.string().min(1, "Select a supplier"),
  quantity: z.number().int().positive("Quantity must be at least 1"),
  unitCost: z.number().min(0, "Unit cost must be 0 or higher"),
  status: z.enum(["pending", "received"]),
  orderDate: z.string().min(10, "Order date is required"),
  notes: z.string().max(500)
});
function PurchasesPage() {
  const { user, products, suppliers, purchases, loadingData, errorMessage, refreshData, formatMoney } = useInventory();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);
  const [notice, setNotice] = useState(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      productId: "",
      supplierId: "",
      quantity: 20,
      unitCost: 0,
      status: "pending",
      orderDate: dayjs().format("YYYY-MM-DD"),
      notes: ""
    }
  });
  const watchedProductId = watch("productId");
  const watchedQty = watch("quantity");
  const watchedUnitCost = watch("unitCost");
  useEffect(() => {
    const product = products.find((p) => p.id === watchedProductId);
    if (product) {
      setValue("unitCost", product.costPrice);
      if (product.supplierId) {
        setValue("supplierId", product.supplierId);
      }
    }
  }, [watchedProductId, products, setValue]);
  useEffect(() => {
    const paramProductId = searchParams.get("productId");
    const paramQty = Number(searchParams.get("qty") || 0);
    if (paramProductId && products.length > 0 && suppliers.length > 0) {
      const target = products.find((p) => p.id === paramProductId);
      if (target) {
        reset({
          productId: target.id,
          supplierId: target.supplierId || suppliers[0]?.id || "",
          quantity: paramQty > 0 ? paramQty : Math.max(10, target.reorderLevel),
          unitCost: target.costPrice,
          status: "pending",
          orderDate: dayjs().format("YYYY-MM-DD"),
          notes: "Replenishment generated from demand forecast recommendation."
        });
        setModalOpen(true);
        setSearchParams({});
      }
    }
  }, [searchParams, products, suppliers, reset, setSearchParams]);
  const filteredPurchases = useMemo(() => {
    return purchases.filter((po) => statusFilter === "all" || po.status === statusFilter);
  }, [purchases, statusFilter]);
  const totals = useMemo(() => {
    const pendingSpend = purchases.filter((p) => p.status === "pending").reduce((a, b) => a + b.totalCost, 0);
    const receivedSpend = purchases.filter((p) => p.status === "received").reduce((a, b) => a + b.totalCost, 0);
    return { pendingSpend, receivedSpend };
  }, [purchases]);
  const openCreateModal = () => {
    setFormError(null);
    const firstProduct = products[0];
    reset({
      productId: firstProduct?.id || "",
      supplierId: firstProduct?.supplierId || suppliers[0]?.id || "",
      quantity: 25,
      unitCost: firstProduct?.costPrice || 0,
      status: "pending",
      orderDate: dayjs().format("YYYY-MM-DD"),
      notes: ""
    });
    setModalOpen(true);
  };
  const onSubmit = async (values) => {
    if (!user) return;
    const product = products.find((p) => p.id === values.productId);
    const supplier = suppliers.find((s) => s.id === values.supplierId);
    if (!product || !supplier) {
      setFormError("Please select both a valid product and supplier.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      const res = await recordPurchaseTransaction(user.uid, {
        product,
        supplier,
        quantity: values.quantity,
        unitCost: values.unitCost,
        status: values.status,
        orderDate: values.orderDate,
        notes: values.notes || ""
      });
      setModalOpen(false);
      if (res.overstockWarning) {
        setNotice(
          `Purchase order logged. Heads up: receiving this order pushes ${product.sku} above its configured max stock cap.`
        );
      } else {
        setNotice(
          values.status === "received" ? `Purchase order received and stock incremented for ${product.sku}.` : `Purchase order created for ${product.sku}.`
        );
      }
      await refreshData();
    } catch (err) {
      const msg = err?.response?.data?.error || (err instanceof Error ? err.message : "Failed to create purchase order.");
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };
  const handleReceive = async (po) => {
    if (!user) return;
    const product = products.find((p) => p.id === po.productId);
    if (!product) return;
    setSubmitting(true);
    setNotice(null);
    setPageError(null);
    try {
      await receivePurchaseOrder(user.uid, po, product);
      setNotice(`Marked ${po.orderNumber} received (+${po.quantity} ${product.unit} added to ${product.sku}).`);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to receive purchase order.");
    } finally {
      setSubmitting(false);
    }
  };
  const handleCancel = async (po) => {
    if (!user) return;
    setSubmitting(true);
    setPageError(null);
    try {
      await cancelPurchaseOrder(user.uid, po);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to cancel purchase order.");
    } finally {
      setSubmitting(false);
    }
  };
  const handleExport = async () => {
    setPageError(null);
    try {
      const headers = [
        "Order Number",
        "Order Date",
        "Expected Date",
        "Received Date",
        "Supplier",
        "SKU",
        "Product",
        "Quantity",
        "Unit Cost",
        "Total Cost",
        "Status"
      ];
      const rows = filteredPurchases.map((po) => [
        po.orderNumber,
        po.orderDate,
        po.expectedDate,
        po.receivedDate,
        po.supplierName,
        po.sku,
        po.productName,
        po.quantity,
        po.unitCost,
        po.totalCost,
        po.status
      ]);
      const res = await exportCsvApi({ reportType: "purchases", headers, rows });
      triggerCsvDownload(res.filename, res.csv);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to export CSV.");
    }
  };
  if (loadingData && purchases.length === 0 && products.length === 0) {
    return <PageLoading cards={3} />;
  }
  if (errorMessage && purchases.length === 0 && products.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }
  return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Purchase Orders</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Track inbound supplier orders and atomically receive stock into your warehouse ledger.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
    type="button"
    onClick={handleExport}
    disabled={filteredPurchases.length === 0}
    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap disabled:opacity-50"
  >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
    type="button"
    onClick={openCreateModal}
    disabled={products.length === 0 || suppliers.length === 0}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap disabled:opacity-50"
  >
            <Plus className="w-4 h-4" />
            New Purchase Order
          </button>
        </div>
      </div>

      {
    /* Summary & Filters */
  }
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pending Inbound Value</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(totals.pendingSpend)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Received Spend</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(totals.receivedSpend)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">Filter by Status</p>
            <div className="flex flex-wrap items-center gap-1 mt-2">
              {["all", "pending", "received", "cancelled"].map((st) => <button
    key={st}
    type="button"
    onClick={() => setStatusFilter(st)}
    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${statusFilter === st ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
  >
                  {st}
                </button>)}
            </div>
          </div>
        </div>
      </div>

      {pageError && <PageError message={pageError} />}
      {notice && <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-700">
            Dismiss
          </button>
        </div>}

      {
    /* PO Table */
  }
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredPurchases.length === 0 ? <div className="p-12 text-center space-y-2">
            <Truck className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No purchase orders found</p>
            <p className="text-xs text-slate-500">
              {products.length === 0 || suppliers.length === 0 ? "Add at least one supplier and product before creating a purchase order." : "Create a purchase order to replenish incoming stock."}
            </p>
          </div> : <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Order # / Date</th>
                  <th className="py-3 px-4">Product & Supplier</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-4">Delivery</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPurchases.map((po) => <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-mono font-medium text-slate-900">{po.orderNumber}</p>
                      <p className="text-xs font-mono text-slate-500">{po.orderDate}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{po.productName}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{po.sku}</span> · {po.supplierName}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {po.quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatMoney(po.totalCost)}
                      <p className="text-xs font-normal text-slate-500">
                        {formatMoney(po.unitCost)}/u
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {po.status === "received" ? `Rec. ${po.receivedDate || po.orderDate}` : po.expectedDate ? `ETA ${po.expectedDate}` : "\u2014"}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold capitalize">
                      <span
    className={po.status === "received" ? "text-emerald-700" : po.status === "pending" ? "text-amber-700" : "text-slate-400"}
  >
                        {po.status}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      {po.status === "pending" ? <div className="inline-flex items-center gap-2">
                          <button
    type="button"
    onClick={() => handleReceive(po)}
    disabled={submitting}
    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md whitespace-nowrap"
  >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receive
                          </button>
                          <button
    type="button"
    onClick={() => handleCancel(po)}
    disabled={submitting}
    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md whitespace-nowrap"
  >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        </div> : <span className="text-xs text-slate-400">Locked</span>}
                    </td>
                  </tr>)}
              </tbody>
            </table>
          </div>}
      </div>

      {
    /* Create PO Modal */
  }
      <Modal
    open={modalOpen}
    onClose={() => setModalOpen(false)}
    title="Create Purchase Order"
    subtitle="Validated via Express API; received orders increment stock atomically."
  >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product</label>
            <select
    {...register("productId")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
              <option value="">Select product...</option>
              {products.map((p) => <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} (On hand: {p.currentStock})
                </option>)}
            </select>
            {errors.productId && <p className="text-xs text-red-600 mt-1">{errors.productId.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
            <select
    {...register("supplierId")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>
                  {s.name} ({s.leadTimeDays}d lead time)
                </option>)}
            </select>
            {errors.supplierId && <p className="text-xs text-red-600 mt-1">{errors.supplierId.message}</p>}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
              <input
    type="number"
    {...register("quantity", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Cost</label>
              <input
    type="number"
    step="0.01"
    {...register("unitCost", { valueAsNumber: true })}
    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
  />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">Order Date</label>
              <input
    type="date"
    {...register("orderDate")}
    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
  />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Initial Order Status
            </label>
            <select
    {...register("status")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
              <option value="pending">Pending Delivery (receive later)</option>
              <option value="received">Received Immediately (increment stock now)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
    rows={2}
    {...register("notes")}
    placeholder="Shipping instructions or supplier PO reference..."
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
            <span className="text-slate-600">Estimated Total Purchase Cost</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {formatMoney((Number(watchedQty) || 0) * (Number(watchedUnitCost) || 0))}
            </span>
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
              {submitting ? "Submitting..." : "Submit Purchase Order"}
            </button>
          </div>
        </form>
      </Modal>
    </div>;
}
export {
  PurchasesPage
};
