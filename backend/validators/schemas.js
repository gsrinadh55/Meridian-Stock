import { z } from 'zod';

const optStr = (max) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => v ?? '');

const productSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  sku: z.string().min(1).max(64),
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80),
  supplierId: optStr(128),
  supplierName: optStr(140),
  unit: z
    .string()
    .max(32)
    .nullish()
    .transform((v) => (v && v.trim() ? v : 'pcs')),
  costPrice: z.coerce.number().min(0).default(0),
  sellingPrice: z.coerce.number().min(0).default(0),
  currentStock: z.coerce.number().min(0).default(0),
  reorderLevel: z.coerce.number().min(0).default(0),
  maxStockLevel: z.coerce
    .number()
    .min(0)
    .default(100)
    .transform((v) => Math.max(1, v)),
  leadTimeDays: z.coerce
    .number()
    .min(0)
    .max(365)
    .default(7)
    .transform((v) => Math.max(1, v)),
  location: optStr(80),
  imageUrl: optStr(500),
  status: z
    .enum(['active', 'discontinued'])
    .nullish()
    .transform((v) => v ?? 'active'),
});

const saleSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  invoiceNumber: z.string().min(1).max(64),
  productId: z.string().min(1).max(128),
  productName: z.string().min(1).max(160),
  sku: z.string().min(1).max(64),
  customerName: optStr(140),
  channel: z
    .enum(['retail', 'wholesale', 'online', 'direct'])
    .nullish()
    .transform((v) => v ?? 'retail'),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
  unitCost: z.coerce.number().min(0).default(0),
  totalRevenue: z.coerce.number().min(0),
  profit: z.coerce.number().default(0),
  saleDate: z.string().min(10).max(40),
  notes: optStr(500),
});

const salesReturnSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  returnNumber: z.string().min(1).max(64),
  saleId: z.string().min(1).max(128),
  invoiceNumber: z.string().min(1).max(64),
  productId: z.string().min(1).max(128),
  productName: z.string().min(1).max(160),
  sku: z.string().min(1).max(64),
  customerName: optStr(140),
  quantity: z.coerce.number().positive(),
  refundAmount: z.coerce.number().min(0),
  restockToInventory: z.boolean().default(true),
  reason: optStr(260),
  returnDate: z.string().min(10).max(40),
});

const purchaseSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  orderNumber: z.string().min(1).max(64),
  supplierId: optStr(128),
  supplierName: optStr(140),
  productId: z.string().min(1).max(128),
  productName: z.string().min(1).max(160),
  sku: z.string().min(1).max(64),
  quantity: z.coerce.number().positive(),
  unitCost: z.coerce.number().min(0),
  totalCost: z.coerce.number().min(0),
  status: z.enum(['pending', 'received', 'cancelled']),
  orderDate: z.string().min(10).max(40),
  expectedDate: optStr(40),
  receivedDate: optStr(40),
  notes: optStr(500),
});

const supplierSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  name: z.string().min(1).max(140),
  contactName: optStr(120),
  email: optStr(180),
  phone: optStr(40),
  address: optStr(260),
  leadTimeDays: z.coerce
    .number()
    .min(0)
    .max(365)
    .default(7)
    .transform((v) => Math.max(1, v)),
  paymentTerms: optStr(80),
  rating: z.coerce
    .number()
    .min(0)
    .max(5)
    .default(4)
    .transform((v) => Math.max(1, v)),
  status: z
    .enum(['active', 'inactive'])
    .nullish()
    .transform((v) => v ?? 'active'),
  notes: optStr(600),
});

const forecastMethodSchema = z.enum([
  'ensemble',
  'moving_average',
  'weighted_moving_average',
  'exponential_smoothing',
  'linear_trend',
]);

const validateSalePayloadSchema = z.object({
  product: productSchema,
  quantity: z.number().int().positive().max(1e5),
  unitPrice: z.number().min(0).max(1e6),
  customerName: z.string().trim().max(140).default('Walk-in Customer'),
  channel: z.enum(['retail', 'wholesale', 'online', 'direct']),
  saleDate: z.string().min(10).max(40),
  notes: z.string().trim().max(500).default(''),
});

const validateReturnPayloadSchema = z.object({
  sale: saleSchema,
  product: productSchema,
  alreadyReturnedQty: z.number().int().min(0).default(0),
  quantity: z.number().int().positive().max(1e5),
  restockToInventory: z.boolean().default(true),
  reason: z.string().trim().min(2).max(260),
  returnDate: z.string().min(10).max(40),
});

const validatePurchasePayloadSchema = z.object({
  product: productSchema,
  supplier: supplierSchema,
  quantity: z.number().int().positive().max(5e5),
  unitCost: z.number().min(0).max(1e6),
  status: z.enum(['pending', 'received']),
  orderDate: z.string().min(10).max(40),
  notes: z.string().trim().max(500).default(''),
});

const validateAdjustmentPayloadSchema = z.object({
  product: productSchema,
  type: z.enum(['adjustment_in', 'adjustment_out', 'return']),
  quantity: z.number().int().positive().max(1e5),
  reason: z.string().trim().min(2).max(260),
  movementDate: z.string().min(10).max(40),
});

const validateCategoryPayloadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().max(300).default(''),
  targetMarginPct: z.number().min(0).max(100),
});

const validateTeamMemberPayloadSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  role: z.enum(['owner', 'manager', 'staff', 'viewer']),
  department: z.string().trim().max(80).default('Operations'),
  status: z.enum(['active', 'invited', 'suspended']).default('active'),
});

const productForecastPayloadSchema = z.object({
  product: productSchema,
  sales: z.array(saleSchema).max(5000),
  method: forecastMethodSchema.default('ensemble'),
  horizonDays: z.number().int().min(7).max(180).default(30),
  historyDays: z.number().int().min(14).max(180).default(60),
  alpha: z.number().min(0.1).max(0.85).optional(),
  windowSize: z.number().int().min(5).max(30).optional(),
});

const portfolioForecastPayloadSchema = z.object({
  products: z.array(productSchema).max(500),
  sales: z.array(saleSchema).max(5000),
  method: forecastMethodSchema.default('ensemble'),
  horizonDays: z.number().int().min(7).max(180).default(30),
  historyDays: z.number().int().min(14).max(180).default(60),
  alpha: z.number().min(0.1).max(0.85).optional(),
  windowSize: z.number().int().min(5).max(30).optional(),
});

const analyticsOverviewPayloadSchema = z.object({
  products: z.array(productSchema).max(500),
  sales: z.array(saleSchema).max(5000),
  salesReturns: z.array(salesReturnSchema).max(2000).optional().default([]),
  purchases: z.array(purchaseSchema).max(2000),
  suppliers: z.array(supplierSchema).max(300),
  daysRange: z.number().int().min(7).max(180).default(30),
});

const csvExportPayloadSchema = z.object({
  reportType: z.enum([
    'inventory',
    'sales',
    'returns',
    'purchases',
    'reorder_plan',
    'slow_stock',
    'audit_logs',
  ]),
  headers: z.array(z.string().max(80)).min(1).max(30),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))).max(5000),
});

export {
  analyticsOverviewPayloadSchema,
  csvExportPayloadSchema,
  forecastMethodSchema,
  portfolioForecastPayloadSchema,
  productForecastPayloadSchema,
  productSchema,
  purchaseSchema,
  saleSchema,
  salesReturnSchema,
  supplierSchema,
  validateAdjustmentPayloadSchema,
  validateCategoryPayloadSchema,
  validatePurchasePayloadSchema,
  validateReturnPayloadSchema,
  validateSalePayloadSchema,
  validateTeamMemberPayloadSchema,
};
