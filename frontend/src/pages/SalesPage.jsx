import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import dayjs from 'dayjs';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { Modal } from '../components/Modal';
import { triggerCsvDownload } from '../components/Layout';
import { PageError, PageLoading } from '../components/PageState';
import { exportCsvApi } from '../lib/apiClient';
import {
  recordSalesReturnTransaction,
  recordSaleTransaction,
} from '../lib/firestoreService';

const PAGE_SIZE = 20;

const saleFormSchema = z.object({
  productId: z.string().min(1, 'Select a product'),
  quantity: z.number().int().positive('Quantity must be at least 1'),
  unitPrice: z.number().min(0, 'Unit price must be 0 or higher'),
  customerName: z.string().trim().max(140),
  channel: z.enum(['retail', 'wholesale', 'online', 'direct']),
  saleDate: z.string().min(10, 'Sale date is required'),
  notes: z.string().max(500),
});

const returnFormSchema = z.object({
  quantity: z.number().int().positive('Return quantity must be at least 1'),
  restockToInventory: z.boolean(),
  reason: z.string().trim().min(3, 'Enter a return reason').max(260),
  returnDate: z.string().min(10, 'Return date is required'),
});

function SalesPage() {
  const {
    user,
    products,
    sales,
    salesReturns,
    loadingData,
    errorMessage,
    refreshData,
    formatMoney,
  } = useInventory();
  const [activeTab, setActiveTab] = useState('sales');
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [returnTargetSale, setReturnTargetSale] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(saleFormSchema),
    defaultValues: {
      productId: '',
      quantity: 1,
      unitPrice: 0,
      customerName: 'Walk-in Customer',
      channel: 'retail',
      saleDate: dayjs().format('YYYY-MM-DD'),
      notes: '',
    },
  });

  const returnForm = useForm({
    resolver: zodResolver(returnFormSchema),
    defaultValues: {
      quantity: 1,
      restockToInventory: true,
      reason: 'Customer returned unopened item',
      returnDate: dayjs().format('YYYY-MM-DD'),
    },
  });

  const watchedProductId = watch('productId');
  const watchedQty = watch('quantity');
  const watchedUnitPrice = watch('unitPrice');
  const selectedProduct = products.find((p) => p.id === watchedProductId);
  const watchedReturnQty = returnForm.watch('quantity');
  const watchedRestock = returnForm.watch('restockToInventory');

  useEffect(() => {
    if (selectedProduct) {
      setValue('unitPrice', selectedProduct.sellingPrice);
    }
  }, [selectedProduct, setValue]);

  const returnedQtyBySale = useMemo(() => {
    const map = new Map();
    for (const r of salesReturns) {
      map.set(r.saleId, (map.get(r.saleId) ?? 0) + r.quantity);
    }
    return map;
  }, [salesReturns]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (channelFilter !== 'all' && s.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.productName.toLowerCase().includes(q) ||
        s.sku.toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q)
      );
    });
  }, [sales, search, channelFilter]);

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesReturns.filter((r) => {
      if (!q) return true;
      return (
        r.returnNumber.toLowerCase().includes(q) ||
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        (r.customerName || '').toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
      );
    });
  }, [salesReturns, search]);

  useEffect(() => {
    setPage(1);
  }, [search, channelFilter, activeTab]);

  const activeListCount = activeTab === 'sales' ? filteredSales.length : filteredReturns.length;
  const totalPages = Math.max(1, Math.ceil(activeListCount / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pagedSales = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredSales.slice(start, start + PAGE_SIZE);
  }, [filteredSales, page]);

  const pagedReturns = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredReturns.slice(start, start + PAGE_SIZE);
  }, [filteredReturns, page]);

  const metrics = useMemo(() => {
    const revenue = filteredSales.reduce((a, b) => a + (Number(b.totalRevenue) || 0), 0);
    const profit = filteredSales.reduce((a, b) => a + (Number(b.profit) || 0), 0);
    const units = filteredSales.reduce((a, b) => a + (Number(b.quantity) || 0), 0);
    const refundsTotal = filteredReturns.reduce((a, b) => a + (Number(b.refundAmount) || 0), 0);
    const returnedUnits = filteredReturns.reduce((a, b) => a + (Number(b.quantity) || 0), 0);
    return { revenue, profit, units, refundsTotal, returnedUnits };
  }, [filteredSales, filteredReturns]);

  const openSaleModal = () => {
    setFormError(null);
    const inStockProduct = products.find((p) => p.currentStock > 0) ?? products[0];
    reset({
      productId: inStockProduct?.id || '',
      quantity: 1,
      unitPrice: inStockProduct?.sellingPrice || 0,
      customerName: '',
      channel: 'retail',
      saleDate: dayjs().format('YYYY-MM-DD'),
      notes: '',
    });
    setModalOpen(true);
  };

  const openReturnModal = (sale) => {
    setFormError(null);
    setReturnTargetSale(sale);
    returnForm.reset({
      quantity: 1,
      restockToInventory: true,
      reason: 'Customer returned unopened item',
      returnDate: dayjs().format('YYYY-MM-DD'),
    });
  };

  const onSubmit = async (values) => {
    if (!user) return;
    const product = products.find((p) => p.id === values.productId);
    if (!product) {
      setFormError('Please select a valid product.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      const res = await recordSaleTransaction(user.uid, {
        product,
        quantity: values.quantity,
        unitPrice: values.unitPrice,
        customerName: values.customerName || 'Walk-in Customer',
        channel: values.channel,
        saleDate: values.saleDate,
        notes: values.notes || '',
      });
      setModalOpen(false);
      if (res.lowStockTriggered) {
        setNotice({
          tone: 'amber',
          text: `Sale recorded. Alert: ${product.sku} is now at or below its reorder level (${product.reorderLevel}).`,
        });
      } else {
        setNotice({
          tone: 'emerald',
          text: `Sale recorded for ${product.sku} (-${values.quantity} ${product.unit} deducted from stock).`,
        });
      }
      await refreshData();
    } catch (err) {
      const msg =
        err?.response?.data?.error || (err instanceof Error ? err.message : 'Failed to record sale.');
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmitReturn = async (values) => {
    if (!user || !returnTargetSale) return;
    const product = products.find((p) => p.id === returnTargetSale.productId);
    if (!product) {
      setFormError('The associated product no longer exists in the catalog.');
      return;
    }
    const alreadyReturnedQty = returnedQtyBySale.get(returnTargetSale.id) ?? 0;
    const remainingReturnable = returnTargetSale.quantity - alreadyReturnedQty;
    if (values.quantity > remainingReturnable) {
      setFormError(
        `Cannot return ${values.quantity} unit(s). Only ${remainingReturnable} unit(s) remain returnable on ${returnTargetSale.invoiceNumber}.`,
      );
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      const res = await recordSalesReturnTransaction(user.uid, {
        sale: returnTargetSale,
        product,
        alreadyReturnedQty,
        quantity: values.quantity,
        restockToInventory: values.restockToInventory,
        reason: values.reason,
        returnDate: values.returnDate,
      });
      setReturnTargetSale(null);
      setNotice({
        tone: 'emerald',
        text: `Processed ${res.returnNumber} (${formatMoney(res.refundAmount)} refund). ${
          values.restockToInventory
            ? `+${values.quantity} ${product.unit} restored to ${product.sku}.`
            : 'Marked non-restockable (damaged/write-off).'
        }`,
      });
      await refreshData();
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        (err instanceof Error ? err.message : 'Failed to process return.');
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = async () => {
    try {
      if (activeTab === 'returns') {
        const headers2 = [
          'Return #',
          'Return Date',
          'Invoice #',
          'SKU',
          'Product',
          'Customer',
          'Quantity',
          'Refund Amount',
          'Restocked',
          'Reason',
        ];
        const rows2 = filteredReturns.map((r) => [
          r.returnNumber,
          r.returnDate,
          r.invoiceNumber,
          r.sku,
          r.productName,
          r.customerName,
          r.quantity,
          r.refundAmount,
          r.restockToInventory ? 'Yes' : 'No',
          r.reason,
        ]);
        const res2 = await exportCsvApi({ reportType: 'returns', headers: headers2, rows: rows2 });
        triggerCsvDownload(res2.filename, res2.csv);
        return;
      }
      const headers = [
        'Invoice',
        'Sale Date',
        'SKU',
        'Product',
        'Customer',
        'Channel',
        'Quantity',
        'Unit Price',
        'Total Revenue',
        'Gross Profit',
      ];
      const rows = filteredSales.map((s) => [
        s.invoiceNumber,
        s.saleDate,
        s.sku,
        s.productName,
        s.customerName,
        s.channel,
        s.quantity,
        s.unitPrice,
        s.totalRevenue,
        s.profit,
      ]);
      const res = await exportCsvApi({ reportType: 'sales', headers, rows });
      triggerCsvDownload(res.filename, res.csv);
    } catch (err) {
      setNotice({
        tone: 'amber',
        text: err instanceof Error ? err.message : 'Failed to export CSV.',
      });
    }
  };

  const activeReturnRemaining = returnTargetSale
    ? Math.max(0, returnTargetSale.quantity - (returnedQtyBySale.get(returnTargetSale.id) ?? 0))
    : 0;

  if (loadingData && sales.length === 0 && products.length === 0) {
    return <PageLoading cards={4} />;
  }

  if (errorMessage && sales.length === 0 && products.length === 0) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Sales & Returns</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Outbound sales deduct stock atomically and feed forecasting; customer returns optionally restock sellable units.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            disabled={activeTab === 'sales' ? filteredSales.length === 0 : filteredReturns.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {activeTab === 'returns' ? 'Export Returns CSV' : 'Export Sales CSV'}
          </button>
          <button
            type="button"
            onClick={openSaleModal}
            disabled={products.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Record Sale
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Filtered Revenue</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatMoney(metrics.revenue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Filtered Gross Profit</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1">
            {formatMoney(metrics.profit)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Units Dispatched</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.units.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Customer Refunds</p>
          <p className="font-mono text-xl font-semibold text-amber-700 tabular-nums mt-1">
            {formatMoney(metrics.refundsTotal)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {filteredReturns.length} return(s) · {metrics.returnedUnits} unit(s)
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 border ${
            notice.tone === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="shrink-0">
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 w-fit max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('sales')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'sales'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sales Ledger ({sales.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('returns')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'returns'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Returns ({salesReturns.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-0 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'sales'
                  ? 'Search invoice, SKU, product, or customer...'
                  : 'Search return #, invoice #, SKU, or reason...'
              }
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
            />
          </div>
        </div>

        {activeTab === 'sales' && (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto max-w-full">
            {['all', 'retail', 'wholesale', 'online', 'direct'].map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  channelFilter === ch
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'sales' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredSales.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No sales recorded</p>
              <p className="text-xs text-slate-500">
                Record product sales to track revenue and power demand forecasting.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Invoice / Date</th>
                      <th className="py-3 px-4">Product / SKU</th>
                      <th className="py-3 px-4">Customer & Channel</th>
                      <th className="py-3 px-4 text-right">Qty</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                      <th className="py-3 px-4 text-right">Gross Profit</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {pagedSales.map((s) => {
                      const returnedQty = returnedQtyBySale.get(s.id) ?? 0;
                      const remainingQty = Math.max(0, s.quantity - returnedQty);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-5">
                            <p className="font-mono font-medium text-slate-900">
                              {s.invoiceNumber}
                            </p>
                            <p className="text-xs font-mono text-slate-500">{s.saleDate}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{s.productName}</p>
                            <p className="text-xs font-mono text-slate-500">{s.sku}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-slate-800">
                              {s.customerName || 'Walk-in Customer'}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">{s.channel}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {s.quantity}
                            {returnedQty > 0 && (
                              <p className="text-xs text-amber-700 font-sans">
                                {returnedQty} returned
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                            {formatMoney(s.totalRevenue)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            {formatMoney(s.profit)}
                          </td>
                          <td className="py-3 px-5 text-right">
                            {remainingQty > 0 ? (
                              <button
                                type="button"
                                onClick={() => openReturnModal(s)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap"
                                title={`Return up to ${remainingQty} unit(s)`}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Return
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Fully Returned</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredSales.length > PAGE_SIZE && (
                <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    Showing {(page - 1) * PAGE_SIZE + 1}–
                    {Math.min(page * PAGE_SIZE, filteredSales.length)} of {filteredSales.length}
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
                      Page {page} / {totalPages}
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
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredReturns.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <RotateCcw className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No customer returns recorded</p>
              <p className="text-xs text-slate-500">
                Select Return on any invoice in the Sales Ledger to log a refund and optionally restock inventory.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Return # / Date</th>
                      <th className="py-3 px-4">Invoice & Customer</th>
                      <th className="py-3 px-4">Product / SKU</th>
                      <th className="py-3 px-4 text-right">Qty</th>
                      <th className="py-3 px-4 text-right">Refund</th>
                      <th className="py-3 px-4">Disposition</th>
                      <th className="py-3 px-5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {pagedReturns.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-5">
                          <p className="font-mono font-medium text-slate-900">{r.returnNumber}</p>
                          <p className="text-xs font-mono text-slate-500">{r.returnDate}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono text-xs font-medium text-slate-800">
                            {r.invoiceNumber}
                          </p>
                          <p className="text-xs text-slate-500">{r.customerName}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{r.productName}</p>
                          <p className="text-xs font-mono text-slate-500">{r.sku}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                          {r.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-amber-700">
                          -{formatMoney(r.refundAmount)}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              r.restockToInventory ? 'text-emerald-700' : 'text-slate-500'
                            }
                          >
                            {r.restockToInventory ? 'Restocked' : 'Non-Restock'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-xs text-slate-600 max-w-xs">{r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredReturns.length > PAGE_SIZE && (
                <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    Showing {(page - 1) * PAGE_SIZE + 1}–
                    {Math.min(page * PAGE_SIZE, filteredReturns.length)} of {filteredReturns.length}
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
                      Page {page} / {totalPages}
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
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Outbound Sale"
        subtitle="Validates available stock before deducting inventory."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product</label>
            <select
              {...register('productId')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} (Available: {p.currentStock} {p.unit})
                </option>
              ))}
            </select>
            {errors.productId && (
              <p className="text-xs text-red-600 mt-1">{errors.productId.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                {...register('quantity', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price</label>
              <input
                type="number"
                step="0.01"
                {...register('unitPrice', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sale Date</label>
              <input
                type="date"
                {...register('saleDate')}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Name
              </label>
              <input
                {...register('customerName')}
                placeholder="Walk-in Customer or Company"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sales Channel
              </label>
              <select
                {...register('channel')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="retail">Retail</option>
                <option value="wholesale">Wholesale</option>
                <option value="online">Online</option>
                <option value="direct">Direct B2B</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              {...register('notes')}
              placeholder="Optional order reference or memo"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
            <span className="text-slate-600">
              Line Total · Est. Profit{' '}
              {formatMoney(
                (Number(watchedQty) || 0) *
                  ((Number(watchedUnitPrice) || 0) - (selectedProduct?.costPrice || 0)),
              )}
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {formatMoney((Number(watchedQty) || 0) * (Number(watchedUnitPrice) || 0))}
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
              {submitting ? 'Recording...' : 'Commit Sale'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(returnTargetSale)}
        onClose={() => setReturnTargetSale(null)}
        title={`Process Return · ${returnTargetSale?.invoiceNumber ?? ''}`}
        subtitle={
          returnTargetSale
            ? `${returnTargetSale.sku} — ${returnTargetSale.productName} · Up to ${activeReturnRemaining} unit(s) returnable`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={returnForm.handleSubmit(onSubmitReturn)} className="space-y-4">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Return Quantity (max {activeReturnRemaining})
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, activeReturnRemaining)}
                {...returnForm.register('quantity', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
              {returnForm.formState.errors.quantity && (
                <p className="text-xs text-red-600 mt-1">
                  {returnForm.formState.errors.quantity.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Return Date</label>
              <input
                type="date"
                {...returnForm.register('returnDate')}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Return Reason</label>
            <input
              {...returnForm.register('reason')}
              placeholder="Wrong item ordered, damaged in transit, quality issue..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {returnForm.formState.errors.reason && (
              <p className="text-xs text-red-600 mt-1">
                {returnForm.formState.errors.reason.message}
              </p>
            )}
          </div>

          <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              {...returnForm.register('restockToInventory')}
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900 block">
                Restock returned units to sellable inventory
              </span>
              Uncheck if units are damaged or defective and should not re-enter available warehouse stock.
            </span>
          </label>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
            <span className="text-slate-600">
              Estimated Refund ({watchedRestock ? 'will restock' : 'write-off'})
            </span>
            <span className="font-mono font-semibold text-amber-700 tabular-nums text-sm">
              {formatMoney((Number(watchedReturnQty) || 0) * (returnTargetSale?.unitPrice || 0))}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setReturnTargetSale(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Processing...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export { SalesPage };
