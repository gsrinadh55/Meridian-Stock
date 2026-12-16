import dayjs from "dayjs";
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
  writeBatch
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, db, handleFirestoreError, OperationType, storage } from "./firebase";
import {
  validateAdjustmentApi,
  validateCategoryApi,
  validatePurchaseApi,
  validateReturnApi,
  validateSaleApi,
  validateTeamMemberApi
} from "./apiClient";
import {
  SCHEMA_LIMITS
} from "../constants/inventory";
function clampStr(val, max) {
  return (val ?? "").trim().slice(0, max);
}
function sanitizeCode(val, max, fallbackPrefix) {
  const cleaned = val.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "-");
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
  if (typeof val === "string") return val;
  return (new Date()).toISOString();
}
function queueAuditLog(batch, uid, module, action, entityId, summary, actorRole = "owner") {
  const logId = generateId("aud");
  const actorEmail = clampStr(auth.currentUser?.email || "workspace@user", SCHEMA_LIMITS.emailMax);
  batch.set(doc(db, "auditLogs", logId), {
    ownerId: uid,
    actorEmail,
    actorRole,
    module,
    action: clampStr(action, 64),
    entityId: clampStr(entityId, SCHEMA_LIMITS.idMax),
    summary: clampStr(summary, SCHEMA_LIMITS.auditSummaryMax),
    createdAt: serverTimestamp()
  });
}
async function writeStandaloneAuditLog(uid, module, action, entityId, summary, actorRole = "owner") {
  const logId = generateId("aud");
  try {
    const actorEmail = clampStr(auth.currentUser?.email || "workspace@user", SCHEMA_LIMITS.emailMax);
    await setDoc(doc(db, "auditLogs", logId), {
      ownerId: uid,
      actorEmail,
      actorRole,
      module,
      action: clampStr(action, 64),
      entityId: clampStr(entityId, SCHEMA_LIMITS.idMax),
      summary: clampStr(summary, SCHEMA_LIMITS.auditSummaryMax),
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
  }
}
async function ensureUserProfile(user) {
  const userRef = doc(db, "users", user.uid);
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
        updatedAt: serializeTimestamp(data.updatedAt)
      };
    }
    const displayName = clampStr(
      user.displayName || user.email?.split("@")[0] || "Operations Lead",
      SCHEMA_LIMITS.displayNameMax
    );
    const businessName = clampStr(
      `${displayName.split(" ")[0]} Supply Co.`,
      SCHEMA_LIMITS.businessNameMax
    );
    const payload = {
      uid: user.uid,
      displayName,
      email: clampStr(user.email || "", SCHEMA_LIMITS.emailMax),
      businessName,
      currency: "USD",
      role: "owner",
      seededDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, payload);
    return {
      uid: user.uid,
      displayName,
      email: payload.email,
      businessName,
      currency: "USD",
      role: "owner",
      seededDemo: false,
      createdAt: (new Date()).toISOString(),
      updatedAt: (new Date()).toISOString()
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}
async function updateUserSettings(uid, updates) {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", uid), {
      displayName: clampStr(updates.displayName, SCHEMA_LIMITS.displayNameMax),
      businessName: clampStr(updates.businessName, SCHEMA_LIMITS.businessNameMax),
      currency: updates.currency,
      updatedAt: serverTimestamp()
    });
    queueAuditLog(
      batch,
      uid,
      "settings",
      "UPDATE_SETTINGS",
      uid,
      `Updated workspace settings (${updates.businessName}, ${updates.currency}).`
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function fetchWorkspaceCollections(uid) {
  const fetchCol = async (colName, maxDocs) => {
    try {
      const q = query(
        collection(db, colName),
        where("ownerId", "==", uid),
        limit(maxDocs)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: d.id,
          createdAt: serializeTimestamp(raw.createdAt),
          updatedAt: raw.updatedAt ? serializeTimestamp(raw.updatedAt) : void 0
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
    auditLogs
  ] = await Promise.all([
    fetchCol("categories", 100),
    fetchCol("suppliers", 100),
    fetchCol("products", 250),
    fetchCol("purchases", 250),
    fetchCol("sales", 500),
    fetchCol("salesReturns", 250),
    fetchCol("inventoryMovements", 300),
    fetchCol("forecastSnapshots", 100),
    fetchCol("teamMembers", 100),
    fetchCol("auditLogs", 250)
  ]);
  categories.sort((a, b) => a.name.localeCompare(b.name));
  suppliers.sort((a, b) => a.name.localeCompare(b.name));
  products.sort((a, b) => a.name.localeCompare(b.name));
  purchases.sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  sales.sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  salesReturns.sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  movements.sort(
    (a, b) => b.movementDate.localeCompare(a.movementDate) || (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
  );
  forecasts.sort((a, b) => b.generatedDate.localeCompare(a.generatedDate));
  teamMembers.sort((a, b) => a.name.localeCompare(b.name));
  auditLogs.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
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
    auditLogs
  };
}
async function saveCategory(uid, input, existingId) {
  const validated = await validateCategoryApi(input);
  const id = existingId || generateId("cat");
  const path = `categories/${id}`;
  const clean = {
    name: clampStr(validated.name, SCHEMA_LIMITS.categoryMax),
    code: sanitizeCode(validated.code, SCHEMA_LIMITS.categoryCodeMax, "CAT"),
    description: clampStr(validated.description, SCHEMA_LIMITS.categoryDescMax),
    targetMarginPct: Math.min(100, Math.max(0, Math.round(validated.targetMarginPct * 10) / 10))
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, "categories", id), {
        ...clean,
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "categories", "UPDATE_CATEGORY", id, `Updated category ${clean.name} (${clean.code}).`);
    } else {
      batch.set(doc(db, "categories", id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "categories", "CREATE_CATEGORY", id, `Created category ${clean.name} (${clean.code}).`);
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
async function deleteCategory(uid, category) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "categories", category.id));
    queueAuditLog(batch, uid, "categories", "DELETE_CATEGORY", category.id, `Deleted category ${category.name}.`);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
  }
}
async function saveSupplier(uid, input, existingId) {
  const id = existingId || generateId("sup");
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
    notes: clampStr(input.notes, SCHEMA_LIMITS.supplierNotesMax)
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, "suppliers", id), {
        ...clean,
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "suppliers", "UPDATE_SUPPLIER", id, `Updated supplier ${clean.name}.`);
    } else {
      batch.set(doc(db, "suppliers", id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "suppliers", "CREATE_SUPPLIER", id, `Added supplier ${clean.name} (${clean.leadTimeDays}d lead).`);
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
async function deleteSupplier(uid, supplier) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "suppliers", supplier.id));
    queueAuditLog(batch, uid, "suppliers", "DELETE_SUPPLIER", supplier.id, `Removed supplier ${supplier.name}.`);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplier.id}`);
  }
}
async function uploadProductImage(uid, productId, file) {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Image must be 2 MB or smaller.");
  }
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    throw new Error("Only JPEG, PNG, and WebP images are supported.");
  }
  const storageRef = ref(storage, `products/${uid}/${productId}_${Date.now()}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}
async function saveProduct(uid, input, existingId) {
  const id = existingId || generateId("prd");
  const path = `products/${id}`;
  const clean = {
    sku: sanitizeCode(input.sku, SCHEMA_LIMITS.skuMax, "SKU"),
    name: clampStr(input.name, SCHEMA_LIMITS.nameMax),
    category: clampStr(input.category, SCHEMA_LIMITS.categoryMax),
    supplierId: clampStr(input.supplierId, SCHEMA_LIMITS.idMax),
    supplierName: clampStr(input.supplierName, SCHEMA_LIMITS.supplierNameMax),
    unit: clampStr(input.unit || "pcs", SCHEMA_LIMITS.unitMax),
    costPrice: Math.max(0, Math.round(Number(input.costPrice) * 100) / 100),
    sellingPrice: Math.max(0, Math.round(Number(input.sellingPrice) * 100) / 100),
    currentStock: Math.max(0, Math.round(Number(input.currentStock))),
    reorderLevel: Math.max(0, Math.round(Number(input.reorderLevel))),
    maxStockLevel: Math.max(1, Math.round(Number(input.maxStockLevel))),
    leadTimeDays: Math.min(365, Math.max(1, Math.round(Number(input.leadTimeDays) || 7))),
    location: clampStr(input.location, SCHEMA_LIMITS.locationMax),
    imageUrl: clampStr(input.imageUrl, SCHEMA_LIMITS.imageUrlMax),
    status: input.status
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, "products", id), {
        ...clean,
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "products", "UPDATE_PRODUCT", id, `Updated SKU ${clean.sku} (${clean.name}).`);
    } else {
      batch.set(doc(db, "products", id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      if (clean.currentStock > 0) {
        const movId = generateId("mov");
        batch.set(doc(db, "inventoryMovements", movId), {
          ownerId: uid,
          productId: id,
          productName: clean.name,
          sku: clean.sku,
          type: "adjustment_in",
          quantityChange: clean.currentStock,
          previousStock: 0,
          newStock: clean.currentStock,
          referenceType: "manual",
          referenceId: id,
          reason: "Opening inventory balance",
          movementDate: dayjs().format("YYYY-MM-DD"),
          createdAt: serverTimestamp()
        });
      }
      queueAuditLog(
        batch,
        uid,
        "products",
        "CREATE_PRODUCT",
        id,
        `Created SKU ${clean.sku} (${clean.name}) with ${clean.currentStock} ${clean.unit} opening stock.`
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
async function deleteProduct(uid, product) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "products", product.id));
    queueAuditLog(batch, uid, "products", "DELETE_PRODUCT", product.id, `Deleted SKU ${product.sku} (${product.name}).`);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
  }
}
async function recordSaleTransaction(uid, params) {
  const validated = await validateSaleApi(params);
  const saleId = generateId("sal");
  const movId = generateId("mov");
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "sales", saleId), {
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
      updatedAt: serverTimestamp()
    });
    batch.update(doc(db, "products", params.product.id), {
      currentStock: validated.newStock,
      updatedAt: serverTimestamp()
    });
    batch.set(doc(db, "inventoryMovements", movId), {
      ownerId: uid,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      type: "sale",
      quantityChange: -params.quantity,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: "sale",
      referenceId: saleId,
      reason: `Sale ${validated.invoiceNumber} (${validated.channel})`,
      movementDate: validated.saleDate,
      createdAt: serverTimestamp()
    });
    queueAuditLog(
      batch,
      uid,
      "sales",
      "RECORD_SALE",
      saleId,
      `Recorded ${validated.invoiceNumber}: sold ${params.quantity} ${params.product.unit} of ${params.product.sku}.`
    );
    await batch.commit();
    return { saleId, lowStockTriggered: validated.lowStockTriggered };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
  }
}
async function recordSalesReturnTransaction(uid, params) {
  const validated = await validateReturnApi(params);
  const returnId = generateId("ret");
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "salesReturns", returnId), {
      ownerId: uid,
      returnNumber: validated.returnNumber,
      saleId: params.sale.id,
      invoiceNumber: params.sale.invoiceNumber,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      customerName: clampStr(params.sale.customerName || "Walk-in Customer", SCHEMA_LIMITS.supplierNameMax),
      quantity: params.quantity,
      refundAmount: validated.refundAmount,
      restockToInventory: validated.restockToInventory,
      reason: clampStr(validated.reason, SCHEMA_LIMITS.reasonMax),
      returnDate: validated.returnDate,
      createdAt: serverTimestamp()
    });
    if (validated.restockToInventory) {
      const movId = generateId("mov");
      batch.update(doc(db, "products", params.product.id), {
        currentStock: validated.newStock,
        updatedAt: serverTimestamp()
      });
      batch.set(doc(db, "inventoryMovements", movId), {
        ownerId: uid,
        productId: params.product.id,
        productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
        sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
        type: "return",
        quantityChange: params.quantity,
        previousStock: validated.previousStock,
        newStock: validated.newStock,
        referenceType: "return",
        referenceId: returnId,
        reason: `Return ${validated.returnNumber} (${params.sale.invoiceNumber}): ${validated.reason}`,
        movementDate: validated.returnDate,
        createdAt: serverTimestamp()
      });
    }
    queueAuditLog(
      batch,
      uid,
      "returns",
      "PROCESS_RETURN",
      returnId,
      `Processed ${validated.returnNumber} for ${params.sale.invoiceNumber}: ${params.quantity} unit(s) of ${params.product.sku} (${validated.restockToInventory ? "restocked" : "damaged/non-restock"}).`
    );
    await batch.commit();
    return {
      returnId,
      returnNumber: validated.returnNumber,
      refundAmount: validated.refundAmount
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `salesReturns/${returnId}`);
  }
}
async function recordPurchaseTransaction(uid, params) {
  const validated = await validatePurchaseApi(params);
  const purchaseId = generateId("po");
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "purchases", purchaseId), {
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
      updatedAt: serverTimestamp()
    });
    if (params.status === "received") {
      const movId = generateId("mov");
      batch.update(doc(db, "products", params.product.id), {
        currentStock: validated.newStock,
        updatedAt: serverTimestamp()
      });
      batch.set(doc(db, "inventoryMovements", movId), {
        ownerId: uid,
        productId: params.product.id,
        productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
        sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
        type: "purchase",
        quantityChange: params.quantity,
        previousStock: validated.previousStock,
        newStock: validated.newStock,
        referenceType: "purchase",
        referenceId: purchaseId,
        reason: `Received ${validated.orderNumber} from ${params.supplier.name}`,
        movementDate: validated.orderDate,
        createdAt: serverTimestamp()
      });
    }
    queueAuditLog(
      batch,
      uid,
      "purchases",
      params.status === "received" ? "CREATE_AND_RECEIVE_PO" : "CREATE_PO",
      purchaseId,
      `Created ${validated.orderNumber} for ${params.quantity} ${params.product.unit} of ${params.product.sku} (${params.status}).`
    );
    await batch.commit();
    return { purchaseId, overstockWarning: validated.overstockWarning };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}
async function receivePurchaseOrder(uid, po, product) {
  const movId = generateId("mov");
  const today = dayjs().format("YYYY-MM-DD");
  const newStock = product.currentStock + po.quantity;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "purchases", po.id), {
      status: "received",
      receivedDate: today,
      notes: po.notes,
      updatedAt: serverTimestamp()
    });
    batch.update(doc(db, "products", product.id), {
      currentStock: newStock,
      updatedAt: serverTimestamp()
    });
    batch.set(doc(db, "inventoryMovements", movId), {
      ownerId: uid,
      productId: product.id,
      productName: clampStr(product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(product.sku, SCHEMA_LIMITS.skuMax),
      type: "purchase",
      quantityChange: po.quantity,
      previousStock: product.currentStock,
      newStock,
      referenceType: "purchase",
      referenceId: po.id,
      reason: `Received ${po.orderNumber} from ${po.supplierName}`,
      movementDate: today,
      createdAt: serverTimestamp()
    });
    queueAuditLog(
      batch,
      uid,
      "purchases",
      "RECEIVE_PO",
      po.id,
      `Received ${po.orderNumber}: +${po.quantity} ${product.unit} added to ${product.sku}.`
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${po.id}`);
  }
}
async function cancelPurchaseOrder(uid, po) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "purchases", po.id), {
      status: "cancelled",
      receivedDate: "",
      notes: po.notes,
      updatedAt: serverTimestamp()
    });
    queueAuditLog(batch, uid, "purchases", "CANCEL_PO", po.id, `Cancelled purchase order ${po.orderNumber}.`);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${po.id}`);
  }
}
async function recordStockAdjustment(uid, params) {
  const validated = await validateAdjustmentApi(params);
  const movId = generateId("mov");
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "products", params.product.id), {
      currentStock: validated.newStock,
      updatedAt: serverTimestamp()
    });
    batch.set(doc(db, "inventoryMovements", movId), {
      ownerId: uid,
      productId: params.product.id,
      productName: clampStr(params.product.name, SCHEMA_LIMITS.nameMax),
      sku: clampStr(params.product.sku, SCHEMA_LIMITS.skuMax),
      type: params.type,
      quantityChange: validated.quantityChange,
      previousStock: validated.previousStock,
      newStock: validated.newStock,
      referenceType: "manual",
      referenceId: params.product.id,
      reason: clampStr(validated.reason, SCHEMA_LIMITS.reasonMax),
      movementDate: validated.movementDate,
      createdAt: serverTimestamp()
    });
    queueAuditLog(
      batch,
      uid,
      "inventory",
      "STOCK_ADJUSTMENT",
      params.product.id,
      `Adjusted ${params.product.sku} by ${validated.quantityChange > 0 ? `+${validated.quantityChange}` : validated.quantityChange} (${validated.reason}).`
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventoryMovements/${movId}`);
  }
}
async function saveForecastSnapshot(uid, result, method) {
  const id = generateId("fcs");
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "forecastSnapshots", id), {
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
      generatedDate: dayjs().format("YYYY-MM-DD"),
      createdAt: serverTimestamp()
    });
    queueAuditLog(
      batch,
      uid,
      "forecasting",
      "SAVE_FORECAST",
      id,
      `Saved ${result.horizonDays}d ${method} forecast for ${result.sku} (${result.predictedTotalDemand} units).`
    );
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `forecastSnapshots/${id}`);
  }
}
async function saveTeamMember(uid, input, existingId) {
  const validated = await validateTeamMemberApi(input);
  const id = existingId || generateId("mbr");
  const path = `teamMembers/${id}`;
  const clean = {
    name: clampStr(validated.name, SCHEMA_LIMITS.displayNameMax),
    email: clampStr(validated.email, SCHEMA_LIMITS.emailMax),
    role: validated.role,
    department: clampStr(validated.department, SCHEMA_LIMITS.departmentMax),
    status: validated.status
  };
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, "teamMembers", id), {
        ...clean,
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "team", "UPDATE_MEMBER", id, `Updated ${clean.name} role to ${clean.role} (${clean.status}).`);
    } else {
      batch.set(doc(db, "teamMembers", id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      queueAuditLog(batch, uid, "team", "ADD_MEMBER", id, `Added team member ${clean.name} (${clean.email}) as ${clean.role}.`);
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
async function deleteTeamMember(uid, member) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "teamMembers", member.id));
    queueAuditLog(batch, uid, "team", "REMOVE_MEMBER", member.id, `Removed team member ${member.name} (${member.email}).`);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamMembers/${member.id}`);
  }
}
async function seedSampleWorkspace(uid) {
  const today = dayjs().startOf("day");
  const categories = [
    { id: generateId("cat"), name: "Electrical", code: "ELC", description: "Industrial lighting, power supplies, and electrical assemblies.", targetMarginPct: 48 },
    { id: generateId("cat"), name: "Packaging", code: "PKG", description: "Corrugated cartons, thermal shipping labels, and void fill.", targetMarginPct: 52 },
    { id: generateId("cat"), name: "Hardware", code: "HRD", description: "Barcode scanners, printers, and warehouse automation gear.", targetMarginPct: 45 },
    { id: generateId("cat"), name: "Instruments", code: "INS", description: "Precision temperature, humidity, and cold-chain sensors.", targetMarginPct: 50 },
    { id: generateId("cat"), name: "Safety", code: "SFT", description: "Personal protective equipment and warehouse safety gear.", targetMarginPct: 50 }
  ];
  const suppliers = [
    {
      id: generateId("sup"),
      name: "Northstar Industrial Supply",
      contactName: "Hannah Alvarez",
      email: "orders@northstar-supply.example",
      phone: "+1 312-555-0184",
      address: "420 Logistics Pkwy, Chicago, IL",
      leadTimeDays: 5,
      paymentTerms: "Net 30",
      rating: 4.8,
      status: "active",
      notes: "Primary warehouse partner for fast-moving electrical & hardware SKUs."
    },
    {
      id: generateId("sup"),
      name: "Pacific Rim Packaging Co.",
      contactName: "Daniel Cho",
      email: "sales@pacificrim-pack.example",
      phone: "+1 206-555-0149",
      address: "890 Harbor Blvd, Seattle, WA",
      leadTimeDays: 8,
      paymentTerms: "Net 45",
      rating: 4.5,
      status: "active",
      notes: "Bulk corrugated boxes, tape, and warehouse consumables."
    },
    {
      id: generateId("sup"),
      name: "Kestrel Precision Instruments",
      contactName: "Claire Dubois",
      email: "fulfillment@kestrel-inst.example",
      phone: "+1 617-555-0122",
      address: "155 Innovation Way, Boston, MA",
      leadTimeDays: 12,
      paymentTerms: "Net 30",
      rating: 4.7,
      status: "active",
      notes: "Specialty measurement sensors and thermal barcode hardware."
    }
  ];
  try {
    const b1 = writeBatch(db);
    for (const c of categories) {
      const { id, ...rest } = c;
      b1.set(doc(db, "categories", id), {
        ownerId: uid,
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    for (const s of suppliers) {
      const { id, ...rest } = s;
      b1.set(doc(db, "suppliers", id), {
        ownerId: uid,
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    b1.set(doc(db, "teamMembers", generateId("mbr")), {
      ownerId: uid,
      name: "Maya Patel",
      email: "maya.patel@supply-ops.example",
      role: "manager",
      department: "Procurement & Planning",
      status: "active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    b1.set(doc(db, "teamMembers", generateId("mbr")), {
      ownerId: uid,
      name: "Devon Brooks",
      email: "devon.brooks@supply-ops.example",
      role: "staff",
      department: "Warehouse Fulfillment",
      status: "active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    await b1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "suppliers");
  }
  const products = [
    {
      id: generateId("prd"),
      sku: "EL-LED-400",
      name: "High-Bay LED Fixture 150W",
      category: "Electrical",
      supplierId: suppliers[0].id,
      supplierName: suppliers[0].name,
      unit: "pcs",
      costPrice: 46,
      sellingPrice: 89,
      currentStock: 18,
      reorderLevel: 35,
      maxStockLevel: 180,
      leadTimeDays: 5,
      location: "Aisle A-02",
      imageUrl: "",
      status: "active",
      dailyRate: 4.2
    },
    {
      id: generateId("prd"),
      sku: "PK-BOX-1210",
      name: "Heavy-Duty Shipping Carton 12x10",
      category: "Packaging",
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      unit: "bundle",
      costPrice: 14.5,
      sellingPrice: 29,
      currentStock: 34,
      reorderLevel: 45,
      maxStockLevel: 260,
      leadTimeDays: 8,
      location: "Aisle B-04",
      imageUrl: "",
      status: "active",
      dailyRate: 5.1
    },
    {
      id: generateId("prd"),
      sku: "HW-SCN-2D",
      name: "Wireless 2D Barcode Scanner",
      category: "Hardware",
      supplierId: suppliers[2].id,
      supplierName: suppliers[2].name,
      unit: "pcs",
      costPrice: 68,
      sellingPrice: 135,
      currentStock: 42,
      reorderLevel: 18,
      maxStockLevel: 90,
      leadTimeDays: 12,
      location: "Cage C-01",
      imageUrl: "",
      status: "active",
      dailyRate: 1.6
    },
    {
      id: generateId("prd"),
      sku: "PK-LBL-4X6",
      name: "Direct Thermal Shipping Labels (4x6)",
      category: "Packaging",
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      unit: "roll",
      costPrice: 7.2,
      sellingPrice: 16.5,
      currentStock: 8,
      reorderLevel: 40,
      maxStockLevel: 240,
      leadTimeDays: 8,
      location: "Aisle B-01",
      imageUrl: "",
      status: "active",
      dailyRate: 6.4
    },
    {
      id: generateId("prd"),
      sku: "EL-PSU-24V",
      name: "DIN-Rail Power Supply 24V 10A",
      category: "Electrical",
      supplierId: suppliers[0].id,
      supplierName: suppliers[0].name,
      unit: "pcs",
      costPrice: 32,
      sellingPrice: 64,
      currentStock: 76,
      reorderLevel: 25,
      maxStockLevel: 120,
      leadTimeDays: 5,
      location: "Aisle A-05",
      imageUrl: "",
      status: "active",
      dailyRate: 1.4
    },
    {
      id: generateId("prd"),
      sku: "IN-SEN-TH2",
      name: "Cold-Chain Temp & Humidity Logger",
      category: "Instruments",
      supplierId: suppliers[2].id,
      supplierName: suppliers[2].name,
      unit: "pcs",
      costPrice: 54,
      sellingPrice: 112,
      currentStock: 145,
      reorderLevel: 15,
      maxStockLevel: 80,
      leadTimeDays: 12,
      location: "Cage C-03",
      imageUrl: "",
      status: "active",
      dailyRate: 0.35
    },
    {
      id: generateId("prd"),
      sku: "SF-GLV-NIT",
      name: "Cut-Resistant Warehouse Gloves (12-Pack)",
      category: "Safety",
      supplierId: suppliers[0].id,
      supplierName: suppliers[0].name,
      unit: "pack",
      costPrice: 18,
      sellingPrice: 38,
      currentStock: 58,
      reorderLevel: 24,
      maxStockLevel: 140,
      leadTimeDays: 5,
      location: "Aisle D-02",
      imageUrl: "",
      status: "active",
      dailyRate: 2.1
    },
    {
      id: generateId("prd"),
      sku: "HW-PRT-THM",
      name: "Industrial Thermal Label Printer",
      category: "Hardware",
      supplierId: suppliers[2].id,
      supplierName: suppliers[2].name,
      unit: "pcs",
      costPrice: 165,
      sellingPrice: 299,
      currentStock: 19,
      reorderLevel: 10,
      maxStockLevel: 45,
      leadTimeDays: 12,
      location: "Cage C-02",
      imageUrl: "",
      status: "active",
      dailyRate: 0.15
    }
  ];
  try {
    const b2 = writeBatch(db);
    for (const p of products) {
      const { id, dailyRate: _unused, ...rest } = p;
      b2.set(doc(db, "products", id), {
        ownerId: uid,
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    await b2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "products");
  }
  try {
    const b3 = writeBatch(db);
    const channels = ["wholesale", "retail", "online", "direct"];
    const customers = [
      "Midwest Distribution LLC",
      "Apex Retail Group",
      "Online Storefront",
      "Harborline Logistics",
      "Metro Build Supply"
    ];
    let invIdx = 1001;
    let sampleReturnSale = null;
    for (let dayOffset = 40; dayOffset >= 1; dayOffset -= 2) {
      const saleDate = today.subtract(dayOffset, "day").format("YYYY-MM-DD");
      for (let pIdx = 0; pIdx < products.length; pIdx++) {
        const p = products[pIdx];
        const shouldRecord = pIdx === products.length - 1 ? dayOffset === 20 || dayOffset === 6 : p.dailyRate >= 3.5 || p.dailyRate >= 1.2 && (dayOffset + pIdx) % 4 === 0 || p.dailyRate < 1.2 && (dayOffset + pIdx) % 10 === 0;
        if (!shouldRecord) continue;
        const growthBoost = pIdx < 4 ? 1 + (40 - dayOffset) / 40 * 0.28 : 1;
        const wave = 0.8 + (dayOffset * 7 + pIdx * 13) % 5 * 0.12;
        const qty = Math.max(1, Math.round(p.dailyRate * 2 * growthBoost * wave));
        const totalRevenue = Math.round(qty * p.sellingPrice * 100) / 100;
        const profit = Math.round(qty * (p.sellingPrice - p.costPrice) * 100) / 100;
        const saleId = generateId("sal");
        const invoiceNumber = `INV-26-${invIdx++}`;
        if (!sampleReturnSale && pIdx === 2) {
          sampleReturnSale = { id: saleId, invoiceNumber, product: p };
        }
        b3.set(doc(db, "sales", saleId), {
          ownerId: uid,
          invoiceNumber,
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          customerName: customers[(dayOffset + pIdx) % customers.length],
          channel: channels[(dayOffset + pIdx) % channels.length],
          quantity: qty,
          unitPrice: p.sellingPrice,
          unitCost: p.costPrice,
          totalRevenue,
          profit,
          saleDate,
          notes: "Historical order record",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    }
    if (sampleReturnSale) {
      const retId = generateId("ret");
      b3.set(doc(db, "salesReturns", retId), {
        ownerId: uid,
        returnNumber: "RET-26-901",
        saleId: sampleReturnSale.id,
        invoiceNumber: sampleReturnSale.invoiceNumber,
        productId: sampleReturnSale.product.id,
        productName: sampleReturnSale.product.name,
        sku: sampleReturnSale.product.sku,
        customerName: "Apex Retail Group",
        quantity: 1,
        refundAmount: sampleReturnSale.product.sellingPrice,
        restockToInventory: true,
        reason: "Customer ordered wrong interface cable; unopened box restocked",
        returnDate: today.subtract(4, "day").format("YYYY-MM-DD"),
        createdAt: serverTimestamp()
      });
    }
    const samplePOs = [
      {
        product: products[0],
        supplier: suppliers[0],
        quantity: 60,
        status: "pending",
        orderDate: today.subtract(2, "day").format("YYYY-MM-DD"),
        expectedDate: today.add(3, "day").format("YYYY-MM-DD"),
        receivedDate: "",
        notes: "Expedited restock for lighting demand."
      },
      {
        product: products[3],
        supplier: suppliers[1],
        quantity: 120,
        status: "pending",
        orderDate: today.subtract(3, "day").format("YYYY-MM-DD"),
        expectedDate: today.add(5, "day").format("YYYY-MM-DD"),
        receivedDate: "",
        notes: "Urgent thermal label replenishment."
      },
      {
        product: products[1],
        supplier: suppliers[1],
        quantity: 100,
        status: "received",
        orderDate: today.subtract(18, "day").format("YYYY-MM-DD"),
        expectedDate: today.subtract(10, "day").format("YYYY-MM-DD"),
        receivedDate: today.subtract(11, "day").format("YYYY-MM-DD"),
        notes: "Received complete on pallet #14."
      },
      {
        product: products[4],
        supplier: suppliers[0],
        quantity: 50,
        status: "received",
        orderDate: today.subtract(22, "day").format("YYYY-MM-DD"),
        expectedDate: today.subtract(17, "day").format("YYYY-MM-DD"),
        receivedDate: today.subtract(17, "day").format("YYYY-MM-DD"),
        notes: "Standard monthly replenishment."
      }
    ];
    samplePOs.forEach((po, idx) => {
      const poId = generateId("po");
      const orderNumber = `PO-26-40${idx + 1}`;
      b3.set(doc(db, "purchases", poId), {
        ownerId: uid,
        orderNumber,
        supplierId: po.supplier.id,
        supplierName: po.supplier.name,
        productId: po.product.id,
        productName: po.product.name,
        sku: po.product.sku,
        quantity: po.quantity,
        unitCost: po.product.costPrice,
        totalCost: Math.round(po.quantity * po.product.costPrice * 100) / 100,
        status: po.status,
        orderDate: po.orderDate,
        expectedDate: po.expectedDate,
        receivedDate: po.receivedDate,
        notes: po.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      if (po.status === "received") {
        b3.set(doc(db, "inventoryMovements", generateId("mov")), {
          ownerId: uid,
          productId: po.product.id,
          productName: po.product.name,
          sku: po.product.sku,
          type: "purchase",
          quantityChange: po.quantity,
          previousStock: Math.max(0, po.product.currentStock - po.quantity),
          newStock: po.product.currentStock,
          referenceType: "purchase",
          referenceId: poId,
          reason: `Received ${orderNumber} from ${po.supplier.name}`,
          movementDate: po.receivedDate,
          createdAt: serverTimestamp()
        });
      }
    });
    products.slice(0, 4).forEach((p) => {
      b3.set(doc(db, "inventoryMovements", generateId("mov")), {
        ownerId: uid,
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        type: "adjustment_in",
        quantityChange: p.currentStock + 25,
        previousStock: 0,
        newStock: p.currentStock + 25,
        referenceType: "manual",
        referenceId: p.id,
        reason: "Cycle count baseline sync",
        movementDate: today.subtract(35, "day").format("YYYY-MM-DD"),
        createdAt: serverTimestamp()
      });
    });
    b3.update(doc(db, "users", uid), {
      seededDemo: true,
      updatedAt: serverTimestamp()
    });
    queueAuditLog(
      b3,
      uid,
      "settings",
      "SEED_WORKSPACE",
      uid,
      "Initialized sample warehouse dataset (5 categories, 3 suppliers, 8 SKUs, 40d sales history)."
    );
    await b3.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "sales");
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
  writeStandaloneAuditLog
};
