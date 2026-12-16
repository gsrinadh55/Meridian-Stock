import dayjs from 'dayjs';
import { buildSeedDataset } from '../../../shared/demoDataset.js';
import {
  computeValidatedAdjustment,
  computeValidatedPurchase,
  computeValidatedReturn,
  computeValidatedSale,
} from '../../../shared/transactionService.js';

const DEMO_STORAGE_KEY = 'meridian_demo_workspace_v1';
const DEMO_ACTIVE_KEY = 'meridian_demo_active_v1';
export const DEMO_UID = 'demo_bang_supply';

function genId(prefix) {
  return `${prefix}_demo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function readRawDemoStore() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.products)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeRawDemoStore(data) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
}

function sortWorkspaceData(data) {
  data.categories.sort((a, b) => a.name.localeCompare(b.name));
  data.suppliers.sort((a, b) => a.name.localeCompare(b.name));
  data.products.sort((a, b) => a.name.localeCompare(b.name));
  data.purchases.sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  data.sales.sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  data.salesReturns.sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  data.movements.sort(
    (a, b) =>
      b.movementDate.localeCompare(a.movementDate) ||
      (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
  );
  data.forecasts.sort((a, b) => b.generatedDate.localeCompare(a.generatedDate));
  data.teamMembers.sort((a, b) => a.name.localeCompare(b.name));
  data.auditLogs.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return data;
}

function appendAudit(data, module, action, entityId, summary) {
  data.auditLogs.unshift({
    id: genId('aud'),
    ownerId: DEMO_UID,
    actorEmail: data.profile?.email || 'demo@bangsupply.example',
    actorRole: data.profile?.role || 'owner',
    module,
    action,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
}

export function isDemoSessionActive() {
  try {
    return localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDemoSessionActive(active) {
  try {
    if (active) {
      localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    } else {
      localStorage.removeItem(DEMO_ACTIVE_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function getOrInitDemoWorkspace(role = 'owner') {
  let data = readRawDemoStore();
  if (!data) {
    data = buildSeedDataset(DEMO_UID, {
      uniqueTag: 'bang',
      businessName: 'Bang Supply Co.',
      displayName: 'Bang Operations Lead',
      email: 'demo@bangsupply.example',
      currency: 'INR',
      role,
    });
    sortWorkspaceData(data);
    writeRawDemoStore(data);
  } else if (role && data.profile && data.profile.role !== role) {
    data.profile.role = role;
    writeRawDemoStore(data);
  }
  return sortWorkspaceData(data);
}

export function resetDemoWorkspace(role = 'owner') {
  const fresh = buildSeedDataset(DEMO_UID, {
    uniqueTag: `bang_${Date.now().toString(36)}`,
    businessName: 'Bang Supply Co.',
    displayName: 'Bang Operations Lead',
    email: 'demo@bangsupply.example',
    currency: 'INR',
    role,
  });
  sortWorkspaceData(fresh);
  writeRawDemoStore(fresh);
  return fresh;
}

export function demoUpdateSettings(updates) {
  const data = getOrInitDemoWorkspace();
  data.profile = {
    ...data.profile,
    displayName: updates.displayName.trim(),
    businessName: updates.businessName.trim(),
    currency: updates.currency,
    updatedAt: new Date().toISOString(),
  };
  appendAudit(
    data,
    'settings',
    'UPDATE_SETTINGS',
    DEMO_UID,
    `Updated workspace settings (${data.profile.businessName}, ${data.profile.currency}).`,
  );
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoSwitchRole(role) {
  const data = getOrInitDemoWorkspace(role);
  data.profile.role = role;
  data.profile.updatedAt = new Date().toISOString();
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoSaveCategory(input, existingId) {
  const data = getOrInitDemoWorkspace();
  const now = new Date().toISOString();
  const clean = {
    name: input.name.trim(),
    code: input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-') || `CAT-${Date.now()}`,
    description: (input.description ?? '').trim(),
    targetMarginPct: Math.min(100, Math.max(0, Math.round(Number(input.targetMarginPct) * 10) / 10)),
  };
  if (existingId) {
    data.categories = data.categories.map((c) =>
      c.id === existingId ? { ...c, ...clean, updatedAt: now } : c,
    );
    appendAudit(
      data,
      'categories',
      'UPDATE_CATEGORY',
      existingId,
      `Updated category ${clean.name} (${clean.code}).`,
    );
  } else {
    const id = genId('cat');
    data.categories.push({ id, ownerId: DEMO_UID, ...clean, createdAt: now, updatedAt: now });
    appendAudit(
      data,
      'categories',
      'CREATE_CATEGORY',
      id,
      `Created category ${clean.name} (${clean.code}).`,
    );
  }
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoDeleteCategory(category) {
  const data = getOrInitDemoWorkspace();
  data.categories = data.categories.filter((c) => c.id !== category.id);
  appendAudit(
    data,
    'categories',
    'DELETE_CATEGORY',
    category.id,
    `Deleted category ${category.name}.`,
  );
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoSaveSupplier(input, existingId) {
  const data = getOrInitDemoWorkspace();
  const now = new Date().toISOString();
  const clean = {
    name: input.name.trim(),
    contactName: (input.contactName ?? '').trim(),
    email: (input.email ?? '').trim(),
    phone: (input.phone ?? '').trim(),
    address: (input.address ?? '').trim(),
    leadTimeDays: Math.min(365, Math.max(1, Math.round(Number(input.leadTimeDays) || 7))),
    paymentTerms: (input.paymentTerms ?? '').trim(),
    rating: Math.min(5, Math.max(1, Number(input.rating) || 4)),
    status: input.status || 'active',
    notes: (input.notes ?? '').trim(),
  };
  if (existingId) {
    data.suppliers = data.suppliers.map((s) =>
      s.id === existingId ? { ...s, ...clean, updatedAt: now } : s,
    );
    appendAudit(data, 'suppliers', 'UPDATE_SUPPLIER', existingId, `Updated supplier ${clean.name}.`);
  } else {
    const id = genId('sup');
    data.suppliers.push({ id, ownerId: DEMO_UID, ...clean, createdAt: now, updatedAt: now });
    appendAudit(
      data,
      'suppliers',
      'CREATE_SUPPLIER',
      id,
      `Added supplier ${clean.name} (${clean.leadTimeDays}d lead).`,
    );
  }
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoDeleteSupplier(supplier) {
  const data = getOrInitDemoWorkspace();
  data.suppliers = data.suppliers.filter((s) => s.id !== supplier.id);
  appendAudit(
    data,
    'suppliers',
    'DELETE_SUPPLIER',
    supplier.id,
    `Removed supplier ${supplier.name}.`,
  );
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoSaveProduct(input, existingId) {
  const data = getOrInitDemoWorkspace();
  const now = new Date().toISOString();
  const clean = {
    sku: input.sku.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-') || `SKU-${Date.now()}`,
    name: input.name.trim(),
    category: input.category.trim(),
    supplierId: (input.supplierId ?? '').trim(),
    supplierName: (input.supplierName ?? '').trim(),
    unit: (input.unit || 'pcs').trim(),
    costPrice: Math.max(0, Math.round(Number(input.costPrice) * 100) / 100),
    sellingPrice: Math.max(0, Math.round(Number(input.sellingPrice) * 100) / 100),
    currentStock: Math.max(0, Math.round(Number(input.currentStock))),
    reorderLevel: Math.max(0, Math.round(Number(input.reorderLevel))),
    maxStockLevel: Math.max(1, Math.round(Number(input.maxStockLevel))),
    leadTimeDays: Math.min(365, Math.max(1, Math.round(Number(input.leadTimeDays) || 7))),
    location: (input.location ?? '').trim(),
    imageUrl: (input.imageUrl ?? '').trim(),
    status: input.status || 'active',
  };

  if (existingId) {
    const prev = data.products.find((p) => p.id === existingId);
    data.products = data.products.map((p) =>
      p.id === existingId ? { ...p, ...clean, updatedAt: now } : p,
    );
    if (prev && prev.currentStock !== clean.currentStock) {
      const diff = clean.currentStock - prev.currentStock;
      data.movements.unshift({
        id: genId('mov'),
        ownerId: DEMO_UID,
        productId: existingId,
        productName: clean.name,
        sku: clean.sku,
        type: diff > 0 ? 'adjustment_in' : 'adjustment_out',
        quantityChange: diff,
        previousStock: prev.currentStock,
        newStock: clean.currentStock,
        referenceType: 'manual',
        referenceId: existingId,
        reason: 'Direct product stock update',
        movementDate: dayjs().format('YYYY-MM-DD'),
        createdAt: now,
      });
    }
    appendAudit(
      data,
      'products',
      'UPDATE_PRODUCT',
      existingId,
      `Updated SKU ${clean.sku} (${clean.name}).`,
    );
  } else {
    const id = genId('prd');
    data.products.push({ id, ownerId: DEMO_UID, ...clean, createdAt: now, updatedAt: now });
    if (clean.currentStock > 0) {
      data.movements.unshift({
        id: genId('mov'),
        ownerId: DEMO_UID,
        productId: id,
        productName: clean.name,
        sku: clean.sku,
        type: 'adjustment_in',
        quantityChange: clean.currentStock,
        previousStock: 0,
        newStock: clean.currentStock,
        referenceType: 'manual',
        referenceId: id,
        reason: 'Opening inventory balance',
        movementDate: dayjs().format('YYYY-MM-DD'),
        createdAt: now,
      });
    }
    appendAudit(
      data,
      'products',
      'CREATE_PRODUCT',
      id,
      `Created SKU ${clean.sku} (${clean.name}) with ${clean.currentStock} ${clean.unit} opening stock.`,
    );
  }
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoDeleteProduct(product) {
  const data = getOrInitDemoWorkspace();
  data.products = data.products.filter((p) => p.id !== product.id);
  appendAudit(
    data,
    'products',
    'DELETE_PRODUCT',
    product.id,
    `Deleted SKU ${product.sku} (${product.name}).`,
  );
  writeRawDemoStore(data);
  return sortWorkspaceData(data);
}

export function demoRecordSale(params) {
  const data = getOrInitDemoWorkspace();
  const product = data.products.find((p) => p.id === params.product.id) ?? params.product;
  const validated = computeValidatedSale({ ...params, product });
  const saleId = genId('sal');
  const now = new Date().toISOString();

  data.sales.unshift({
    id: saleId,
    ownerId: DEMO_UID,
    invoiceNumber: validated.invoiceNumber,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    customerName: validated.customerName,
    channel: validated.channel,
    quantity: params.quantity,
    unitPrice: params.unitPrice,
    unitCost: validated.unitCost,
    totalRevenue: validated.totalRevenue,
    profit: validated.profit,
    saleDate: validated.saleDate,
    notes: validated.notes || '',
    createdAt: now,
    updatedAt: now,
  });

  data.products = data.products.map((p) =>
    p.id === product.id ? { ...p, currentStock: validated.newStock, updatedAt: now } : p,
  );

  data.movements.unshift({
    id: genId('mov'),
    ownerId: DEMO_UID,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    type: 'sale',
    quantityChange: -params.quantity,
    previousStock: validated.previousStock,
    newStock: validated.newStock,
    referenceType: 'sale',
    referenceId: saleId,
    reason: `Sale ${validated.invoiceNumber} (${validated.channel})`,
    movementDate: validated.saleDate,
    createdAt: now,
  });

  appendAudit(
    data,
    'sales',
    'RECORD_SALE',
    saleId,
    `Recorded ${validated.invoiceNumber}: sold ${params.quantity} ${product.unit} of ${product.sku}.`,
  );

  writeRawDemoStore(data);
  return { saleId, lowStockTriggered: validated.lowStockTriggered };
}

export function demoRecordSalesReturn(params) {
  const data = getOrInitDemoWorkspace();
  const product = data.products.find((p) => p.id === params.product.id) ?? params.product;
  const validated = computeValidatedReturn({ ...params, product });
  const returnId = genId('ret');
  const now = new Date().toISOString();

  data.salesReturns.unshift({
    id: returnId,
    ownerId: DEMO_UID,
    returnNumber: validated.returnNumber,
    saleId: params.sale.id,
    invoiceNumber: params.sale.invoiceNumber,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    customerName: params.sale.customerName || 'Walk-in Customer',
    quantity: params.quantity,
    refundAmount: validated.refundAmount,
    restockToInventory: validated.restockToInventory,
    reason: validated.reason,
    returnDate: validated.returnDate,
    createdAt: now,
  });

  if (validated.restockToInventory) {
    data.products = data.products.map((p) =>
      p.id === product.id ? { ...p, currentStock: validated.newStock, updatedAt: now } : p,
    );
    data.movements.unshift({
      id: genId('mov'),
      ownerId: DEMO_UID,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      type: 'return',
      quantityChange: params.quantity,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: 'return',
      referenceId: returnId,
      reason: `Return ${validated.returnNumber} (${params.sale.invoiceNumber}): ${validated.reason}`,
      movementDate: validated.returnDate,
      createdAt: now,
    });
  }

  appendAudit(
    data,
    'returns',
    'PROCESS_RETURN',
    returnId,
    `Processed ${validated.returnNumber} for ${params.sale.invoiceNumber}: ${params.quantity} unit(s) of ${product.sku} (${validated.restockToInventory ? 'restocked' : 'non-restock'}).`,
  );

  writeRawDemoStore(data);
  return {
    returnId,
    returnNumber: validated.returnNumber,
    refundAmount: validated.refundAmount,
  };
}

export function demoRecordPurchase(params) {
  const data = getOrInitDemoWorkspace();
  const product = data.products.find((p) => p.id === params.product.id) ?? params.product;
  const supplier = data.suppliers.find((s) => s.id === params.supplier.id) ?? params.supplier;
  const validated = computeValidatedPurchase({ ...params, product, supplier });
  const purchaseId = genId('po');
  const now = new Date().toISOString();

  data.purchases.unshift({
    id: purchaseId,
    ownerId: DEMO_UID,
    orderNumber: validated.orderNumber,
    supplierId: supplier.id,
    supplierName: supplier.name,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    quantity: params.quantity,
    unitCost: params.unitCost,
    totalCost: validated.totalCost,
    status: params.status,
    orderDate: validated.orderDate,
    expectedDate: validated.expectedDate,
    receivedDate: validated.receivedDate,
    notes: validated.notes || '',
    createdAt: now,
    updatedAt: now,
  });

  if (params.status === 'received') {
    data.products = data.products.map((p) =>
      p.id === product.id ? { ...p, currentStock: validated.newStock, updatedAt: now } : p,
    );
    data.movements.unshift({
      id: genId('mov'),
      ownerId: DEMO_UID,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      type: 'purchase',
      quantityChange: params.quantity,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: 'purchase',
      referenceId: purchaseId,
      reason: `Received ${validated.orderNumber} from ${supplier.name}`,
      movementDate: validated.orderDate,
      createdAt: now,
    });
  }

  appendAudit(
    data,
    'purchases',
    params.status === 'received' ? 'CREATE_AND_RECEIVE_PO' : 'CREATE_PO',
    purchaseId,
    `Created ${validated.orderNumber} for ${params.quantity} ${product.unit} of ${product.sku} (${params.status}).`,
  );

  writeRawDemoStore(data);
  return { purchaseId, overstockWarning: validated.overstockWarning };
}

export function demoReceivePurchaseOrder(po, product) {
  const data = getOrInitDemoWorkspace();
  const currentProduct = data.products.find((p) => p.id === product.id) ?? product;
  const today = dayjs().format('YYYY-MM-DD');
  const now = new Date().toISOString();
  const newStock = currentProduct.currentStock + po.quantity;

  data.purchases = data.purchases.map((item) =>
    item.id === po.id ? { ...item, status: 'received', receivedDate: today, updatedAt: now } : item,
  );
  data.products = data.products.map((p) =>
    p.id === currentProduct.id ? { ...p, currentStock: newStock, updatedAt: now } : p,
  );
  data.movements.unshift({
    id: genId('mov'),
    ownerId: DEMO_UID,
    productId: currentProduct.id,
    productName: currentProduct.name,
    sku: currentProduct.sku,
    type: 'purchase',
    quantityChange: po.quantity,
    previousStock: currentProduct.currentStock,
    newStock,
    referenceType: 'purchase',
    referenceId: po.id,
    reason: `Received ${po.orderNumber} from ${po.supplierName}`,
    movementDate: today,
    createdAt: now,
  });
  appendAudit(
    data,
    'purchases',
    'RECEIVE_PO',
    po.id,
    `Received ${po.orderNumber}: +${po.quantity} ${currentProduct.unit} added to ${currentProduct.sku}.`,
  );

  writeRawDemoStore(data);
}

export function demoCancelPurchaseOrder(po) {
  const data = getOrInitDemoWorkspace();
  const now = new Date().toISOString();
  data.purchases = data.purchases.map((item) =>
    item.id === po.id ? { ...item, status: 'cancelled', receivedDate: '', updatedAt: now } : item,
  );
  appendAudit(data, 'purchases', 'CANCEL_PO', po.id, `Cancelled purchase order ${po.orderNumber}.`);
  writeRawDemoStore(data);
}

export function demoRecordStockAdjustment(params) {
  const data = getOrInitDemoWorkspace();
  const product = data.products.find((p) => p.id === params.product.id) ?? params.product;
  const validated = computeValidatedAdjustment({ ...params, product });
  const now = new Date().toISOString();

  data.products = data.products.map((p) =>
    p.id === product.id ? { ...p, currentStock: validated.newStock, updatedAt: now } : p,
  );
  data.movements.unshift({
    id: genId('mov'),
    ownerId: DEMO_UID,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    type: params.type,
    quantityChange: validated.quantityChange,
    previousStock: validated.previousStock,
    newStock: validated.newStock,
    referenceType: 'manual',
    referenceId: product.id,
    reason: validated.reason,
    movementDate: validated.movementDate,
    createdAt: now,
  });
  appendAudit(
    data,
    'inventory',
    'STOCK_ADJUSTMENT',
    product.id,
    `Adjusted ${product.sku} by ${validated.quantityChange > 0 ? `+${validated.quantityChange}` : validated.quantityChange} (${validated.reason}).`,
  );
  writeRawDemoStore(data);
}

export function demoSaveForecastSnapshot(result, method) {
  const data = getOrInitDemoWorkspace();
  const id = genId('fcs');
  const now = new Date().toISOString();
  data.forecasts.unshift({
    id,
    ownerId: DEMO_UID,
    productId: result.productId,
    productName: result.productName,
    sku: result.sku,
    method,
    horizonDays: result.horizonDays,
    predictedTotalDemand: result.predictedTotalDemand,
    avgDailyDemand: result.avgDailyDemand,
    recommendedReorderQty: result.recommendedReorderQty,
    daysUntilStockout: result.daysUntilStockout,
    velocityClass: result.velocityClass,
    confidenceScore: result.confidenceScore,
    generatedDate: dayjs().format('YYYY-MM-DD'),
    createdAt: now,
  });
  appendAudit(
    data,
    'forecasting',
    'SAVE_FORECAST',
    id,
    `Saved ${result.horizonDays}d ${method} forecast for ${result.sku} (${result.predictedTotalDemand} units).`,
  );
  writeRawDemoStore(data);
  return id;
}

export function demoSaveTeamMember(input, existingId) {
  const data = getOrInitDemoWorkspace();
  const now = new Date().toISOString();
  const clean = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    department: (input.department ?? 'Operations').trim(),
    status: input.status || 'active',
  };
  if (existingId) {
    data.teamMembers = data.teamMembers.map((m) =>
      m.id === existingId ? { ...m, ...clean, updatedAt: now } : m,
    );
    appendAudit(
      data,
      'team',
      'UPDATE_MEMBER',
      existingId,
      `Updated ${clean.name} role to ${clean.role} (${clean.status}).`,
    );
  } else {
    const id = genId('mbr');
    data.teamMembers.push({ id, ownerId: DEMO_UID, ...clean, createdAt: now, updatedAt: now });
    appendAudit(
      data,
      'team',
      'ADD_MEMBER',
      id,
      `Added team member ${clean.name} (${clean.email}) as ${clean.role}.`,
    );
  }
  writeRawDemoStore(data);
}

export function demoDeleteTeamMember(member) {
  const data = getOrInitDemoWorkspace();
  data.teamMembers = data.teamMembers.filter((m) => m.id !== member.id);
  appendAudit(
    data,
    'team',
    'REMOVE_MEMBER',
    member.id,
    `Removed team member ${member.name} (${member.email}).`,
  );
  writeRawDemoStore(data);
}
