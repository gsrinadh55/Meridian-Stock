import { z } from "zod";
const productSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  sku: z.string().min(1).max(64),
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80),
  supplierId: z.string().max(128),
  supplierName: z.string().max(140),
  unit: z.string().min(1).max(32),
  costPrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  currentStock: z.number().min(0),
  reorderLevel: z.number().min(0),
  maxStockLevel: z.number().min(1),
  leadTimeDays: z.number().min(1).max(365),
  location: z.string().max(80).default(""),
  imageUrl: z.string().max(500).default(""),
  status: z.enum(["active", "discontinued"]).default("active")
});
const saleSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  invoiceNumber: z.string().min(1).max(64),
  productId: z.string().min(1).max(128),
  productName: z.string().min(1).max(160),
  sku: z.string().min(1).max(64),
  customerName: z.string().max(140).default(""),
  channel: z.enum(["retail", "wholesale", "online", "direct"]),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  unitCost: z.number().min(0),
  totalRevenue: z.number().min(0),
  profit: z.number(),
  saleDate: z.string().min(10).max(40),
  notes: z.string().max(500).default("")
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
  customerName: z.string().max(140).default(""),
  quantity: z.number().positive(),
  refundAmount: z.number().min(0),
  restockToInventory: z.boolean(),
  reason: z.string().min(1).max(260),
  returnDate: z.string().min(10).max(40)
});
const purchaseSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  orderNumber: z.string().min(1).max(64),
  supplierId: z.string().min(1).max(128),
  supplierName: z.string().min(1).max(140),
  productId: z.string().min(1).max(128),
  productName: z.string().min(1).max(160),
  sku: z.string().min(1).max(64),
  quantity: z.number().positive(),
  unitCost: z.number().min(0),
  totalCost: z.number().min(0),
  status: z.enum(["pending", "received", "cancelled"]),
  orderDate: z.string().min(10).max(40),
  expectedDate: z.string().max(40).default(""),
  receivedDate: z.string().max(40).default(""),
  notes: z.string().max(500).default("")
});
const supplierSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128),
  name: z.string().min(1).max(140),
  contactName: z.string().max(120).default(""),
  email: z.string().max(180).default(""),
  phone: z.string().max(40).default(""),
  address: z.string().max(260).default(""),
  leadTimeDays: z.number().min(1).max(365),
  paymentTerms: z.string().max(80).default(""),
  rating: z.number().min(1).max(5),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().max(600).default("")
});
const forecastMethodSchema = z.enum([
  "ensemble",
  "moving_average",
  "weighted_moving_average",
  "exponential_smoothing",
  "linear_trend"
]);
const validateSalePayloadSchema = z.object({
  product: productSchema,
  quantity: z.number().int().positive().max(1e5),
  unitPrice: z.number().min(0).max(1e6),
  customerName: z.string().trim().max(140).default("Walk-in Customer"),
  channel: z.enum(["retail", "wholesale", "online", "direct"]),
  saleDate: z.string().min(10).max(40),
  notes: z.string().trim().max(500).default("")
});
const validateReturnPayloadSchema = z.object({
  sale: saleSchema,
  product: productSchema,
  alreadyReturnedQty: z.number().int().min(0).default(0),
  quantity: z.number().int().positive().max(1e5),
  restockToInventory: z.boolean().default(true),
  reason: z.string().trim().min(2).max(260),
  returnDate: z.string().min(10).max(40)
});
const validatePurchasePayloadSchema = z.object({
  product: productSchema,
  supplier: supplierSchema,
  quantity: z.number().int().positive().max(5e5),
  unitCost: z.number().min(0).max(1e6),
  status: z.enum(["pending", "received"]),
  orderDate: z.string().min(10).max(40),
  notes: z.string().trim().max(500).default("")
});
const validateAdjustmentPayloadSchema = z.object({
  product: productSchema,
  type: z.enum(["adjustment_in", "adjustment_out", "return"]),
  quantity: z.number().int().positive().max(1e5),
  reason: z.string().trim().min(2).max(260),
  movementDate: z.string().min(10).max(40)
});
const validateCategoryPayloadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().max(300).default(""),
  targetMarginPct: z.number().min(0).max(100)
});
const validateTeamMemberPayloadSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  role: z.enum(["owner", "manager", "staff", "viewer"]),
  department: z.string().trim().max(80).default("Operations"),
  status: z.enum(["active", "invited", "suspended"]).default("active")
});
const productForecastPayloadSchema = z.object({
  product: productSchema,
  sales: z.array(saleSchema).max(2e3),
  method: forecastMethodSchema.default("ensemble"),
  horizonDays: z.number().int().min(7).max(180).default(30),
  historyDays: z.number().int().min(14).max(180).default(60),
  alpha: z.number().min(0.1).max(0.85).optional(),
  windowSize: z.number().int().min(5).max(30).optional()
});
const portfolioForecastPayloadSchema = z.object({
  products: z.array(productSchema).max(500),
  sales: z.array(saleSchema).max(3e3),
  method: forecastMethodSchema.default("ensemble"),
  horizonDays: z.number().int().min(7).max(180).default(30),
  historyDays: z.number().int().min(14).max(180).default(60),
  alpha: z.number().min(0.1).max(0.85).optional(),
  windowSize: z.number().int().min(5).max(30).optional()
});
const analyticsOverviewPayloadSchema = z.object({
  products: z.array(productSchema).max(500),
  sales: z.array(saleSchema).max(3e3),
  salesReturns: z.array(salesReturnSchema).max(1e3).optional().default([]),
  purchases: z.array(purchaseSchema).max(2e3),
  suppliers: z.array(supplierSchema).max(300),
  daysRange: z.number().int().min(7).max(180).default(30)
});
const csvExportPayloadSchema = z.object({
  reportType: z.enum([
    "inventory",
    "sales",
    "returns",
    "purchases",
    "reorder_plan",
    "slow_stock",
    "audit_logs"
  ]),
  headers: z.array(z.string().max(80)).min(1).max(30),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))).max(5e3)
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
  validateTeamMemberPayloadSchema
};
