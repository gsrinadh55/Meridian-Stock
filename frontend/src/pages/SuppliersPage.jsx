import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Edit2, Plus, Star, Trash2 } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { Modal } from '../components/Modal';
import { PageError, PageLoading } from '../components/PageState';
import { deleteSupplier, saveSupplier } from '../lib/firestoreService';
import { round2 } from '../../../shared/math.js';

const supplierFormSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(140),
  contactName: z.string().trim().max(120),
  email: z.string().trim().max(180),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(260),
  leadTimeDays: z.number().int().min(1).max(365),
  paymentTerms: z.string().trim().max(80),
  rating: z.number().min(1).max(5),
  status: z.enum(['active', 'inactive']),
  notes: z.string().trim().max(600),
});

function SuppliersPage() {
  const {
    user,
    suppliers,
    products,
    purchases,
    analytics,
    loadingData,
    errorMessage,
    refreshData,
    formatMoney,
  } = useInventory();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);

  // Compute live supplier performance directly if analytics is pending, matching by ID or name
  const perfMap = useMemo(() => {
    if (analytics?.supplierPerformance?.length) {
      return new Map(analytics.supplierPerformance.map((s) => [s.supplierId, s]));
    }
    const supplierIds = new Set(suppliers.map((s) => s.id));
    const matches = (rec, sup) => {
      if (rec.supplierId && rec.supplierId === sup.id) return true;
      if (!rec.supplierId || !supplierIds.has(rec.supplierId)) {
        return (
          Boolean(sup.name) &&
          String(rec.supplierName ?? '').trim().toLowerCase() === sup.name.trim().toLowerCase()
        );
      }
      return false;
    };
    const activeProducts = products.filter((p) => p.status !== 'discontinued');
    return new Map(
      suppliers.map((sup) => {
        const supPos = purchases.filter((po) => matches(po, sup));
        const nonCancelled = supPos.filter((po) => po.status !== 'cancelled');
        const received = supPos.filter((po) => po.status === 'received').length;
        const spend = round2(nonCancelled.reduce((a, b) => a + (Number(b.totalCost) || 0), 0));
        const skuIds = new Set(activeProducts.filter((p) => matches(p, sup)).map((p) => p.id));
        for (const po of nonCancelled) {
          if (po.productId) skuIds.add(po.productId);
        }
        return [
          sup.id,
          {
            supplierId: sup.id,
            skuCount: skuIds.size,
            totalSpend: spend,
            totalOrders: supPos.length,
            fulfillmentRate:
              nonCancelled.length > 0 ? Math.round((received / nonCancelled.length) * 100) : 100,
          },
        ];
      }),
    );
  }, [analytics, suppliers, products, purchases]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: {
      name: '',
      contactName: '',
      email: '',
      phone: '',
      address: '',
      leadTimeDays: 7,
      paymentTerms: 'Net 30',
      rating: 4.5,
      status: 'active',
      notes: '',
    },
  });

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    reset({
      name: '',
      contactName: '',
      email: '',
      phone: '',
      address: '',
      leadTimeDays: 7,
      paymentTerms: 'Net 30',
      rating: 4.5,
      status: 'active',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (supplier) => {
    setEditing(supplier);
    setFormError(null);
    reset({
      name: supplier.name,
      contactName: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
      leadTimeDays: supplier.leadTimeDays,
      paymentTerms: supplier.paymentTerms,
      rating: supplier.rating,
      status: supplier.status,
      notes: supplier.notes,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    if (!user) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await saveSupplier(
        user.uid,
        {
          name: values.name,
          contactName: values.contactName || '',
          email: values.email || '',
          phone: values.phone || '',
          address: values.address || '',
          leadTimeDays: values.leadTimeDays,
          paymentTerms: values.paymentTerms || '',
          rating: values.rating,
          status: values.status,
          notes: values.notes || '',
        },
        editing?.id,
      );
      setModalOpen(false);
      await refreshData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (supplier) => {
    if (!user) return;
    setSubmitting(true);
    setPageError(null);
    try {
      await deleteSupplier(user.uid, supplier);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to delete supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingData && suppliers.length === 0) {
    return <PageLoading cards={2} />;
  }

  if (errorMessage && suppliers.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Suppliers</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor supplier lead times, fulfillment performance, payment terms, and spend volume.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      {pageError && <PageError message={pageError} onRetry={() => refreshData()} />}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {suppliers.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No suppliers configured</p>
            <p className="text-xs text-slate-500">
              Add suppliers to track lead times and link purchase orders to your catalog.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Supplier</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4 text-right">Lead Time</th>
                  <th className="py-3 px-4 text-right">SKUs</th>
                  <th className="py-3 px-4 text-right">PO Spend</th>
                  <th className="py-3 px-4 text-right">Fulfillment</th>
                  <th className="py-3 px-4 text-right">Rating</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {suppliers.map((sup) => {
                  const perf = perfMap.get(sup.id);
                  return (
                    <tr key={sup.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{sup.name}</p>
                        <p className="text-xs text-slate-500">
                          {sup.paymentTerms || 'Standard'} ·{' '}
                          <span
                            className={
                              sup.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                            }
                          >
                            {sup.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">{sup.contactName || '—'}</p>
                        <p className="text-xs text-slate-500">
                          {sup.email || sup.phone || 'No contact info'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {sup.leadTimeDays}d
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {perf?.skuCount ?? 0}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatMoney(perf?.totalSpend ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {perf ? `${perf.fulfillmentRate}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        <span className="inline-flex items-center gap-1 justify-end">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          {Number(sup.rating || 0).toFixed(1)}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(sup)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            title="Edit supplier"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(sup)}
                            disabled={submitting}
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
                            title="Delete supplier"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Supplier'}
        subtitle="Lead time directly informs safety stock and dynamic reorder calculations."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name</label>
            <input
              {...register('name')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Account Contact
              </label>
              <input
                {...register('contactName')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                {...register('email')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                {...register('phone')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Terms
              </label>
              <input
                {...register('paymentTerms')}
                placeholder="Net 30, Net 45, Prepaid"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lead Time (days)
              </label>
              <input
                type="number"
                {...register('leadTimeDays', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rating (1–5)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                {...register('rating', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              {...register('address')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              {...register('notes')}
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
              {submitting ? 'Saving...' : editing ? 'Update Supplier' : 'Add Supplier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export { SuppliersPage };
