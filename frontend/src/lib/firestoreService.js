import dayjs from 'dayjs';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  validateAdjustmentApi,
  validateCategoryApi,
  validatePurchaseApi,
  validateReturnApi,
  validateSaleApi,
  validateTeamMemberApi,
} from './apiClient';
import { SCHEMA_LIMITS } from '../constants/inventory';
import { buildSeedDataset } from '../../../shared/demoDataset.js';
import {
  DEMO_UID,
  demoCancelPurchaseOrder,
  demoDeleteCategory,
  demoDeleteProduct,
  demoDeleteSupplier,
  demoDeleteTeamMember,
  demoReceivePurchaseOrder,
  demoRecordPurchase,
  demoRecordSale,
  demoRecordSalesReturn,
  demoRecordStockAdjustment,
  demoSaveCategory,
  demoSaveForecastSnapshot,
  demoSaveProduct,
  demoSaveSupplier,
  demoSaveTeamMember,
  demoUpdateSettings,
  getOrInitDemoWorkspace,
  resetDemoWorkspace,
} from './demoWorkspace';

function clampStr(val, max) {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeCode(val, max, fallbackPrefix) {
  const cleaned = val
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-');
  return cleaned.slice(0, max) || `${fallbackPrefix}-${Date.now()}`;
}

function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function serializeTimestamp(val) {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function queueAuditLog(batch, uid, module, action, entityId, summary, actorRole = 'owner') {
  const logId = generateId('aud');
  const actorEmail = clampStr(
    auth.currentUser?.email || 'workspace@user',
    SCHEMA_LIMITS.emailMax,
  );
  batch.set(doc(db, 'auditLogs', logId), {
    ownerId: uid,
    actorEmail,
    actorRole,
    module,
    action: clampStr(action, 64),
    entityId: clampStr(entityId, SCHEMA_LIMITS.idMax),
    summary: clampStr(summary, SCHEMA_LIMITS.auditSummaryMax),
    createdAt: serverTimestamp(),
  });
}

async function writeStandaloneAuditLog(
  uid,
  module,
  action,
  entityId,
  summary,
  actorRole = 'owner',
) {
  if (uid === DEMO_UID) return;
  const logId = generateId('aud');
  try {
    const actorEmail = clampStr(
      auth.currentUser?.email || 'workspace@user',
      SCHEMA_LIMITS.emailMax,
    );
    await setDoc(doc(db, 'auditLogs', logId), {
      ownerId: uid,
      actorEmail,
      actorRole,
      module,
      action: clampStr(action, 64),
      entityId: clampStr(entityId, SCHEMA_LIMITS.idMax),
      summary: clampStr(summary, SCHEMA_LIMITS.auditSummaryMax),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
  }
}

async function ensureUserProfile(user) {
  if (user.uid === DEMO_UID) {
    return getOrInitDemoWorkspace(user.role || 'owner').profile;
  }
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        displayName: data.displayName,
        email: data.email,
        businessName: data.businessName,
        currency: data.currency,
        role: data.role,
        seededDemo: Boolean(data.seededDemo),
        createdAt: serializeTimestamp(data.createdAt),
        updatedAt: serializeTimestamp(data.updatedAt),
      };
    }
    const displayName = clampStr(
      user.displayName || user.email?.split('@')[0] || 'Operations Lead',
      SCHEMA_LIMITS.displayNameMax,
    );
    const businessName = clampStr(
      `${displayName.split(' ')[0]} Supply Co.`,
      SCHEMA_LIMITS.businessNameMax,
    );
    const payload = {
      uid: user.uid,
      displayName,
      email: clampStr(user.email || '', SCHEMA_LIMITS.emailMax),
      businessName,
      currency: 'USD',
      role: 'owner',
      seededDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, payload);
    return {
      uid: user.uid,
      displayName,
      email: payload.email,
      businessName,
      currency: 'USD',
      role: 'owner',
      seededDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

async function updateUserSettings(uid, updates) {
  if (uid === DEMO_UID) {
    demoUpdateSettings(updates);
    return;
  }
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, SCHEMA_LIMITS.displayNameMax),
      businessName: clampStr(updates.businessName, SCHEMA_LIMITS.businessNameMax),
      currency: updates.currency,
      updatedAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'settings',
      'UPDATE_SETTINGS',
      uid,
      `Updated workspace settings (${updates.businessName}, ${updates.currency}).`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchWorkspaceCollections(uid) {
  if (uid === DEMO_UID) {
    const demo = getOrInitDemoWorkspace();
    return {
      categories: demo.categories,
      suppliers: demo.suppliers,
      products: demo.products,
      purchases: demo.purchases,
      sales: demo.sales,
      salesReturns: demo.salesReturns,
      movements: demo.movements,
      forecasts: demo.forecasts,
      teamMembers: demo.teamMembers,
      auditLogs: demo.auditLogs,
    };
  }

  const fetchCol = async (colName, maxDocs) => {
    try {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxDocs));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: d.id,
          createdAt: serializeTimestamp(raw.createdAt),
          updatedAt: raw.updatedAt ? serializeTimestamp(raw.updatedAt) : undefined,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [
    categories,
    suppliers,
    products,
    purchases,
    sales,
    salesReturns,
    movements,
    forecasts,
    teamMembers,
    auditLogs,
  ] = await Promise.all([
    fetchCol('categories', 200),
    fetchCol('suppliers', 200),
    fetchCol('products', 500),
    fetchCol('purchases', 500),
    fetchCol('sales', 1500),
    fetchCol('salesReturns', 500),
    fetchCol('inventoryMovements', 1500),
    fetchCol('forecastSnapshots', 200),
    fetchCol('teamMembers', 200),
    fetchCol('auditLogs', 500),
  ]);

  categories.sort((a, b) => a.name.localeCompare(b.name));
  suppliers.sort((a, b) => a.name.localeCompare(b.name));
  products.sort((a, b) => a.name.localeCompare(b.name));
  purchases.sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  sales.sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  salesReturns.sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  movements.sort(
    (a, b) =>
      b.movementDate.localeCompare(a.movementDate) ||
      (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
  );
  forecasts.sort((a, b) => b.generatedDate.localeCompare(a.generatedDate));
  teamMembers.sort((a, b) => a.name.localeCompare(b.name));
  auditLogs.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

  return {
    categories,
    suppliers,
    products,
    purchases,
    sales,
    salesReturns,
    movements,
    forecasts,
    teamMembers,
    auditLogs,
  };
}

async function saveCategory(uid, input, existingId) {
  const validated = await validateCategoryApi(input);
  if (uid === DEMO_UID) {
    demoSaveCategory(validated, existingId);
    return existingId || 'demo_cat';
  }
  const id = existingId || generateId('cat');
  const path = `categories/${id}`;
  const clean = {
    name: clampStr(validated.name, SCHEMA_LIMITS.categoryMax),
    code: sanitizeCode(validated.code, SCHEMA_LIMITS.categoryCodeMax, 'CAT'),
    description: clampStr(validated.description, SCHEMA_LIMITS.categoryDescMax),
    targetMarginPct: Math.min(100, Math.max(0, Math.round(validated.targetMarginPct * 10) / 10)),
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'categories', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(
        batch,
        uid,
        'categories',
        'UPDATE_CATEGORY',
        id,
        `Updated category ${clean.name} (${clean.code}).`,
      );
    } else {
      batch.set(doc(db, 'categories', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(
        batch,
        uid,
        'categories',
        'CREATE_CATEGORY',
        id,
        `Created category ${clean.name} (${clean.code}).`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function deleteCategory(uid, category) {
  if (uid === DEMO_UID) {
    demoDeleteCategory(category);
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'categories', category.id));
    queueAuditLog(
      batch,
      uid,
      'categories',
      'DELETE_CATEGORY',
      category.id,
      `Deleted category ${category.name}.`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
  }
}

async function saveSupplier(uid, input, existingId) {
  if (uid === DEMO_UID) {
    demoSaveSupplier(input, existingId);
    return existingId || 'demo_sup';
  }
  const id = existingId || generateId('sup');
  const path = `suppliers/${id}`;
  const clean = {
    name: clampStr(input.name, SCHEMA_LIMITS.supplierNameMax),
    contactName: clampStr(input.contactName, SCHEMA_LIMITS.displayNameMax),
    email: clampStr(input.email, SCHEMA_LIMITS.emailMax),
    phone: clampStr(input.phone, SCHEMA_LIMITS.phoneMax),
    address: clampStr(input.address, SCHEMA_LIMITS.addressMax),
    leadTimeDays: Math.min(365, Math.max(1, Math.round(Number(input.leadTimeDays) || 7))),
    paymentTerms: clampStr(input.paymentTerms, SCHEMA_LIMITS.paymentTermsMax),
    rating: Math.min(5, Math.max(1, Number(input.rating) || 4)),
    status: input.status,
    notes: clampStr(input.notes, SCHEMA_LIMITS.supplierNotesMax),
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'suppliers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(batch, uid, 'suppliers', 'UPDATE_SUPPLIER', id, `Updated supplier ${clean.name}.`);
    } else {
      batch.set(doc(db, 'suppliers', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(
        batch,
        uid,
        'suppliers',
        'CREATE_SUPPLIER',
        id,
        `Added supplier ${clean.name} (${clean.leadTimeDays}d lead).`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function deleteSupplier(uid, supplier) {
  if (uid === DEMO_UID) {
    demoDeleteSupplier(supplier);
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'suppliers', supplier.id));
    queueAuditLog(
      batch,
      uid,
      'suppliers',
      'DELETE_SUPPLIER',
      supplier.id,
      `Removed supplier ${supplier.name}.`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplier.id}`);
  }
}

async function uploadProductImage(uid, productId, file) {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image must be 2 MB or smaller.');
  }
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPEG, PNG, and WebP images are supported.');
  }
  if (uid === DEMO_UID) {
    return '';
  }
  const storageRef = ref(storage, `products/${uid}/${productId}_${Date.now()}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

async function saveProduct(uid, input, existingId) {
  if (uid === DEMO_UID) {
    demoSaveProduct(input, existingId);
    return existingId || 'demo_prd';
  }
  const id = existingId || generateId('prd');
  const path = `products/${id}`;
  const clean = {
    sku: sanitizeCode(input.sku, SCHEMA_LIMITS.skuMax, 'SKU'),
    name: clampStr(input.name, SCHEMA_LIMITS.nameMax),
    category: clampStr(input.category, SCHEMA_LIMITS.categoryMax),
    supplierId: clampStr(input.supplierId, SCHEMA_LIMITS.idMax),
    supplierName: clampStr(input.supplierName, SCHEMA_LIMITS.supplierNameMax),
    unit: clampStr(input.unit || 'pcs', SCHEMA_LIMITS.unitMax),
    costPrice: Math.max(0, Math.round(Number(input.costPrice) * 100) / 100),
    sellingPrice: Math.max(0, Math.round(Number(input.sellingPrice) * 100) / 100),
    currentStock: Math.max(0, Math.round(Number(input.currentStock))),
    reorderLevel: Math.max(0, Math.round(Number(input.reorderLevel))),
    maxStockLevel: Math.max(1, Math.round(Number(input.maxStockLevel))),
    leadTimeDays: Math.min(365, Math.max(1, Math.round(Number(input.leadTimeDays) || 7))),
    location: clampStr(input.location, SCHEMA_LIMITS.locationMax),
    imageUrl: clampStr(input.imageUrl, SCHEMA_LIMITS.imageUrlMax),
    status: input.status,
  };
  try {
    let previousStock = null;
    if (existingId) {
      const existingSnap = await getDoc(doc(db, 'products', id));
      if (existingSnap.exists()) {
        previousStock = Number(existingSnap.data().currentStock ?? 0);
      }
    }

    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'products', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      if (previousStock !== null && clean.currentStock !== previousStock) {
        const diff = clean.currentStock - previousStock;
        const movId = generateId('mov');
        batch.set(doc(db, 'inventoryMovements', movId), {
          ownerId: uid,
          productId: id,
          productName: clean.name,
          sku: clean.sku,
          type: diff > 0 ? 'adjustment_in' : 'adjustment_out',
          quantityChange: diff,
          previousStock,
          newStock: clean.currentStock,
          referenceType: 'manual',
          referenceId: id,
          reason: 'Direct product stock update',
          movementDate: dayjs().format('YYYY-MM-DD'),
          createdAt: serverTimestamp(),
        });
      }
      queueAuditLog(
        batch,
        uid,
        'products',
        'UPDATE_PRODUCT',
        id,
        `Updated SKU ${clean.sku} (${clean.name}).`,
      );
    } else {
      batch.set(doc(db, 'products', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (clean.currentStock > 0) {
        const movId = generateId('mov');
        batch.set(doc(db, 'inventoryMovements', movId), {
          ownerId: uid,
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
          createdAt: serverTimestamp(),
        });
      }
      queueAuditLog(
        batch,
        uid,
        'products',
        'CREATE_PRODUCT',
        id,
        `Created SKU ${clean.sku} (${clean.name}) with ${clean.currentStock} ${clean.unit} opening stock.`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function deleteProduct(uid, product) {
  if (uid === DEMO_UID) {
    demoDeleteProduct(product);
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', product.id));
    queueAuditLog(
      batch,
      uid,
      'products',
      'DELETE_PRODUCT',
      product.id,
      `Deleted SKU ${product.sku} (${product.name}).`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
  }
}

async function recordSaleTransaction(uid, params) {
  if (uid === DEMO_UID) {
    return demoRecordSale(params);
  }
  const validated = await validateSaleApi(params);
  const saleId = generateId('sal');
  const movId = generateId('mov');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'sales', saleId), {
      ownerId: uid,
      invoiceNumber: validated.invoiceNumber,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      customerName: clampStr(validated.customerName, SCHEMA_LIMITS.supplierNameMax),
      channel: validated.channel,
      quantity: params.quantity,
      unitPrice: params.unitPrice,
      unitCost: validated.unitCost,
      totalRevenue: validated.totalRevenue,
      profit: validated.profit,
      saleDate: validated.saleDate,
      notes: clampStr(validated.notes, SCHEMA_LIMITS.notesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'products', params.product.id), {
      currentStock: validated.newStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventoryMovements', movId), {
      ownerId: uid,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      type: 'sale',
      quantityChange: -params.quantity,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: 'sale',
      referenceId: saleId,
      reason: `Sale ${validated.invoiceNumber} (${validated.channel})`,
      movementDate: validated.saleDate,
      createdAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'sales',
      'RECORD_SALE',
      saleId,
      `Recorded ${validated.invoiceNumber}: sold ${params.quantity} ${params.product.unit} of ${params.product.sku}.`,
    );
    await batch.commit();
    return { saleId, lowStockTriggered: validated.lowStockTriggered };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
  }
}

async function recordSalesReturnTransaction(uid, params) {
  if (uid === DEMO_UID) {
    return demoRecordSalesReturn(params);
  }
  const validated = await validateReturnApi(params);
  const returnId = generateId('ret');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'salesReturns', returnId), {
      ownerId: uid,
      returnNumber: validated.returnNumber,
      saleId: params.sale.id,
      invoiceNumber: params.sale.invoiceNumber,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      customerName: clampStr(
        params.sale.customerName || 'Walk-in Customer',
        SCHEMA_LIMITS.supplierNameMax,
      ),
      quantity: params.quantity,
      refundAmount: validated.refundAmount,
      restockToInventory: validated.restockToInventory,
      reason: clampStr(validated.reason, SCHEMA_LIMITS.reasonMax),
      returnDate: validated.returnDate,
      createdAt: serverTimestamp(),
    });
    if (validated.restockToInventory) {
      const movId = generateId('mov');
      batch.update(doc(db, 'products', params.product.id), {
        currentStock: validated.newStock,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventoryMovements', movId), {
        ownerId: uid,
        productId: params.product.id,
        productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
        sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
        type: 'return',
        quantityChange: params.quantity,
        previousStock: validated.previousStock,
        newStock: validated.newStock,
        referenceType: 'return',
        referenceId: returnId,
        reason: `Return ${validated.returnNumber} (${params.sale.invoiceNumber}): ${validated.reason}`,
        movementDate: validated.returnDate,
        createdAt: serverTimestamp(),
      });
    }
    queueAuditLog(
      batch,
      uid,
      'returns',
      'PROCESS_RETURN',
      returnId,
      `Processed ${validated.returnNumber} for ${params.sale.invoiceNumber}: ${params.quantity} unit(s) of ${params.product.sku} (${validated.restockToInventory ? 'restocked' : 'damaged/non-restock'}).`,
    );
    await batch.commit();
    return {
      returnId,
      returnNumber: validated.returnNumber,
      refundAmount: validated.refundAmount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `salesReturns/${returnId}`);
  }
}

async function recordPurchaseTransaction(uid, params) {
  if (uid === DEMO_UID) {
    return demoRecordPurchase(params);
  }
  const validated = await validatePurchaseApi(params);
  const purchaseId = generateId('po');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'purchases', purchaseId), {
      ownerId: uid,
      orderNumber: validated.orderNumber,
      supplierId: params.supplier.id,
      supplierName: clampStr(params.supplier.name, SCHEMA_LIMITS.supplierNameMax),
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      quantity: params.quantity,
      unitCost: params.unitCost,
      totalCost: validated.totalCost,
      status: params.status,
      orderDate: validated.orderDate,
      expectedDate: validated.expectedDate,
      receivedDate: validated.receivedDate,
      notes: clampStr(validated.notes, SCHEMA_LIMITS.notesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (params.status === 'received') {
      const movId = generateId('mov');
      batch.update(doc(db, 'products', params.product.id), {
        currentStock: validated.newStock,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventoryMovements', movId), {
        ownerId: uid,
        productId: params.product.id,
        productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
        sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
        type: 'purchase',
        quantityChange: params.quantity,
        previousStock: validated.previousStock,
        newStock: validated.newStock,
        referenceType: 'purchase',
        referenceId: purchaseId,
        reason: `Received ${validated.orderNumber} from ${params.supplier.name}`,
        movementDate: validated.orderDate,
        createdAt: serverTimestamp(),
      });
    }
    queueAuditLog(
      batch,
      uid,
      'purchases',
      params.status === 'received' ? 'CREATE_AND_RECEIVE_PO' : 'CREATE_PO',
      purchaseId,
      `Created ${validated.orderNumber} for ${params.quantity} ${params.product.unit} of ${params.product.sku} (${params.status}).`,
    );
    await batch.commit();
    return { purchaseId, overstockWarning: validated.overstockWarning };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

async function receivePurchaseOrder(uid, po, product) {
  if (uid === DEMO_UID) {
    demoReceivePurchaseOrder(po, product);
    return;
  }
  const movId = generateId('mov');
  const today = dayjs().format('YYYY-MM-DD');
  const newStock = product.currentStock + po.quantity;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'purchases', po.id), {
      status: 'received',
      receivedDate: today,
      notes: po.notes,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'products', product.id), {
      currentStock: newStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventoryMovements', movId), {
      ownerId: uid,
      productId: product.id,
      productName: clampStr(product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(product.sku, SCHEMA_LIMITS.skuMax),
      type: 'purchase',
      quantityChange: po.quantity,
      previousStock: product.currentStock,
      newStock,
      referenceType: 'purchase',
      referenceId: po.id,
      reason: `Received ${po.orderNumber} from ${po.supplierName}`,
      movementDate: today,
      createdAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'purchases',
      'RECEIVE_PO',
      po.id,
      `Received ${po.orderNumber}: +${po.quantity} ${product.unit} added to ${product.sku}.`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${po.id}`);
  }
}

async function cancelPurchaseOrder(uid, po) {
  if (uid === DEMO_UID) {
    demoCancelPurchaseOrder(po);
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'purchases', po.id), {
      status: 'cancelled',
      receivedDate: '',
      notes: po.notes,
      updatedAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'purchases',
      'CANCEL_PO',
      po.id,
      `Cancelled purchase order ${po.orderNumber}.`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${po.id}`);
  }
}

async function recordStockAdjustment(uid, params) {
  if (uid === DEMO_UID) {
    demoRecordStockAdjustment(params);
    return;
  }
  const validated = await validateAdjustmentApi(params);
  const movId = generateId('mov');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', params.product.id), {
      currentStock: validated.newStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventoryMovements', movId), {
      ownerId: uid,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      type: params.type,
      quantityChange: validated.quantityChange,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: 'manual',
      referenceId: params.product.id,
      reason: clampStr(validated.reason, SCHEMA_LIMITS.reasonMax),
      movementDate: validated.movementDate,
      createdAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'inventory',
      'STOCK_ADJUSTMENT',
      params.product.id,
      `Adjusted ${params.product.sku} by ${validated.quantityChange > 0 ? `+${validated.quantityChange}` : validated.quantityChange} (${validated.reason}).`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventoryMovements/${movId}`);
  }
}

async function saveForecastSnapshot(uid, result, method) {
  if (uid === DEMO_UID) {
    return demoSaveForecastSnapshot(result, method);
  }
  const id = generateId('fcs');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'forecastSnapshots', id), {
      ownerId: uid,
      productId: result.productId,
      productName: clampStr(result.productName, SCHEMA_LIMITS.nameMax),
      sku: clampStr(result.sku, SCHEMA_LIMITS.skuMax),
      method,
      horizonDays: result.horizonDays,
      predictedTotalDemand: result.predictedTotalDemand,
      avgDailyDemand: result.avgDailyDemand,
      recommendedReorderQty: result.recommendedReorderQty,
      daysUntilStockout: result.daysUntilStockout,
      velocityClass: result.velocityClass,
      confidenceScore: result.confidenceScore,
      generatedDate: dayjs().format('YYYY-MM-DD'),
      createdAt: serverTimestamp(),
    });
    queueAuditLog(
      batch,
      uid,
      'forecasting',
      'SAVE_FORECAST',
      id,
      `Saved ${result.horizonDays}d ${method} forecast for ${result.sku} (${result.predictedTotalDemand} units).`,
    );
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `forecastSnapshots/${id}`);
  }
}

async function saveTeamMember(uid, input, existingId) {
  const validated = await validateTeamMemberApi(input);
  if (uid === DEMO_UID) {
    demoSaveTeamMember(validated, existingId);
    return existingId || 'demo_mbr';
  }
  const id = existingId || generateId('mbr');
  const path = `teamMembers/${id}`;
  const clean = {
    name: clampStr(validated.name, SCHEMA_LIMITS.displayNameMax),
    email: clampStr(validated.email, SCHEMA_LIMITS.emailMax),
    role: validated.role,
    department: clampStr(validated.department, SCHEMA_LIMITS.departmentMax),
    status: validated.status,
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'teamMembers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(
        batch,
        uid,
        'team',
        'UPDATE_MEMBER',
        id,
        `Updated ${clean.name} role to ${clean.role} (${clean.status}).`,
      );
    } else {
      batch.set(doc(db, 'teamMembers', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      queueAuditLog(
        batch,
        uid,
        'team',
        'ADD_MEMBER',
        id,
        `Added team member ${clean.name} (${clean.email}) as ${clean.role}.`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function deleteTeamMember(uid, member) {
  if (uid === DEMO_UID) {
    demoDeleteTeamMember(member);
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'teamMembers', member.id));
    queueAuditLog(
      batch,
      uid,
      'team',
      'REMOVE_MEMBER',
      member.id,
      `Removed team member ${member.name} (${member.email}).`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamMembers/${member.id}`);
  }
}

async function commitInChunks(entries) {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const slice = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const apply of slice) {
      apply(batch);
    }
    await batch.commit();
  }
}

async function seedSampleWorkspace(uid) {
  if (uid === DEMO_UID) {
    resetDemoWorkspace();
    return;
  }

  const dataset = buildSeedDataset(uid, {
    uniqueTag: Date.now().toString(36),
    businessName: 'Bang Supply Co.',
    displayName: auth.currentUser?.displayName || 'Operations Lead',
    email: auth.currentUser?.email || 'workspace@user',
  });

  try {
    // Stage 1: categories, suppliers, teamMembers
    const stage1 = [
      ...dataset.categories.map(({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'categories', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
      ...dataset.suppliers.map(({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'suppliers', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
      ...dataset.teamMembers.map(({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'teamMembers', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
    ];
    await commitInChunks(stage1);

    // Stage 2: products (references suppliers)
    const stage2 = dataset.products.map(
      ({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'products', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      },
    );
    await commitInChunks(stage2);

    // Stage 3: sales & purchases (references products & suppliers)
    const stage3 = [
      ...dataset.sales.map(({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'sales', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
      ...dataset.purchases.map(({ id, createdAt: _c, updatedAt: _u, ...rest }) => (batch) => {
        batch.set(doc(db, 'purchases', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
    ];
    await commitInChunks(stage3);

    // Stage 4: returns, reconciled movements, user flag, audit log
    const stage4 = [
      ...dataset.salesReturns.map(({ id, createdAt: _c, ...rest }) => (batch) => {
        batch.set(doc(db, 'salesReturns', id), {
          ...rest,
          createdAt: serverTimestamp(),
        });
      }),
      ...dataset.movements
        .filter((m) => m.quantityChange !== 0)
        .map(({ id, createdAt: _c, ...rest }) => (batch) => {
          batch.set(doc(db, 'inventoryMovements', id), {
            ...rest,
            createdAt: serverTimestamp(),
          });
        }),
      (batch) => {
        batch.update(doc(db, 'users', uid), {
          seededDemo: true,
          updatedAt: serverTimestamp(),
        });
      },
      (batch) => {
        queueAuditLog(
          batch,
          uid,
          'settings',
          'SEED_WORKSPACE',
          uid,
          `Initialized sample warehouse dataset (${dataset.categories.length} categories, ${dataset.suppliers.length} suppliers, ${dataset.products.length} SKUs, ${dataset.sales.length} sales, ${dataset.movements.length} ledger entries).`,
        );
      },
    ];
    await commitInChunks(stage4);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedSampleWorkspace');
  }
}

export {
  cancelPurchaseOrder,
  deleteCategory,
  deleteProduct,
  deleteSupplier,
  deleteTeamMember,
  ensureUserProfile,
  fetchWorkspaceCollections,
  receivePurchaseOrder,
  recordPurchaseTransaction,
  recordSaleTransaction,
  recordSalesReturnTransaction,
  recordStockAdjustment,
  saveCategory,
  saveForecastSnapshot,
  saveProduct,
  saveSupplier,
  saveTeamMember,
  seedSampleWorkspace,
  updateUserSettings,
  uploadProductImage,
  writeStandaloneAuditLog,
};
