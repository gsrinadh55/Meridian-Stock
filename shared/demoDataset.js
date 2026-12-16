import dayjs from 'dayjs';
import { round2 } from './math.js';

function makeId(prefix, idx, uniqueTag) {
  return `${prefix}_${uniqueTag}_${idx}`;
}

/**
 * Generates a fully reconciled dataset for Bang Supply Co. (or a seeded user workspace).
 * Every opening balance, purchase receipt, sale, and restocked return emits an exact
 * inventory movement whose running balance reconciles 1:1 with product.currentStock.
 */
export function buildSeedDataset(ownerId, options = {}) {
  const uniqueTag = options.uniqueTag || Date.now().toString(36);
  const businessName = options.businessName || 'Bang Supply Co.';
  const displayName = options.displayName || 'Operations Lead';
  const email = options.email || 'demo@bangsupply.example';
  const currency = options.currency || 'INR';
  const role = options.role || 'owner';
  const today = dayjs().startOf('day');
  const nowIso = new Date().toISOString();

  const categories = [
    {
      id: makeId('cat', 1, uniqueTag),
      ownerId,
      name: 'Electrical',
      code: 'ELC',
      description: 'Industrial lighting, power supplies, and electrical assemblies.',
      targetMarginPct: 48,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('cat', 2, uniqueTag),
      ownerId,
      name: 'Packaging',
      code: 'PKG',
      description: 'Corrugated cartons, thermal shipping labels, and void fill.',
      targetMarginPct: 52,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('cat', 3, uniqueTag),
      ownerId,
      name: 'Hardware',
      code: 'HRD',
      description: 'Barcode scanners, printers, and warehouse automation gear.',
      targetMarginPct: 45,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('cat', 4, uniqueTag),
      ownerId,
      name: 'Instruments',
      code: 'INS',
      description: 'Precision temperature, humidity, and cold-chain sensors.',
      targetMarginPct: 50,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('cat', 5, uniqueTag),
      ownerId,
      name: 'Safety',
      code: 'SFT',
      description: 'Personal protective equipment and warehouse safety gear.',
      targetMarginPct: 50,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const suppliers = [
    {
      id: makeId('sup', 1, uniqueTag),
      ownerId,
      name: 'Northstar Industrial Supply',
      contactName: 'Hannah Alvarez',
      email: 'orders@northstar-supply.example',
      phone: '+91 98201 44120',
      address: '420 MIDC Industrial Area, Pune, MH',
      leadTimeDays: 5,
      paymentTerms: 'Net 30',
      rating: 4.8,
      status: 'active',
      notes: 'Primary warehouse partner for fast-moving electrical & safety SKUs.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('sup', 2, uniqueTag),
      ownerId,
      name: 'Pacific Rim Packaging Co.',
      contactName: 'Daniel Cho',
      email: 'sales@pacificrim-pack.example',
      phone: '+91 98450 31890',
      address: '890 Peenya Logistics Park, Bengaluru, KA',
      leadTimeDays: 8,
      paymentTerms: 'Net 45',
      rating: 4.5,
      status: 'active',
      notes: 'Bulk corrugated cartons, tape, and thermal shipping labels.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('sup', 3, uniqueTag),
      ownerId,
      name: 'Kestrel Precision Instruments',
      contactName: 'Claire Dubois',
      email: 'fulfillment@kestrel-inst.example',
      phone: '+91 98112 77045',
      address: '155 Tech Hub Rd, Hyderabad, TS',
      leadTimeDays: 12,
      paymentTerms: 'Net 30',
      rating: 4.7,
      status: 'active',
      notes: 'Specialty measurement sensors and thermal barcode hardware.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const productSpecs = [
    {
      id: makeId('prd', 1, uniqueTag),
      sku: 'EL-LED-400',
      name: 'High-Bay LED Fixture 150W',
      category: 'Electrical',
      supplier: suppliers[0],
      unit: 'pcs',
      costPrice: 1450,
      sellingPrice: 2690,
      targetStock: 18,
      reorderLevel: 35,
      maxStockLevel: 180,
      leadTimeDays: 5,
      location: 'Aisle A-02',
      dailyRate: 4.2,
    },
    {
      id: makeId('prd', 2, uniqueTag),
      sku: 'PK-BOX-1210',
      name: 'Heavy-Duty Shipping Carton 12x10',
      category: 'Packaging',
      supplier: suppliers[1],
      unit: 'bundle',
      costPrice: 320,
      sellingPrice: 640,
      targetStock: 34,
      reorderLevel: 45,
      maxStockLevel: 260,
      leadTimeDays: 8,
      location: 'Aisle B-04',
      dailyRate: 5.1,
    },
    {
      id: makeId('prd', 3, uniqueTag),
      sku: 'HW-SCN-2D',
      name: 'Wireless 2D Barcode Scanner',
      category: 'Hardware',
      supplier: suppliers[2],
      unit: 'pcs',
      costPrice: 2150,
      sellingPrice: 3990,
      targetStock: 42,
      reorderLevel: 18,
      maxStockLevel: 90,
      leadTimeDays: 12,
      location: 'Cage C-01',
      dailyRate: 1.6,
    },
    {
      id: makeId('prd', 4, uniqueTag),
      sku: 'PK-LBL-4X6',
      name: 'Direct Thermal Shipping Labels (4x6)',
      category: 'Packaging',
      supplier: suppliers[1],
      unit: 'roll',
      costPrice: 180,
      sellingPrice: 395,
      targetStock: 8,
      reorderLevel: 40,
      maxStockLevel: 240,
      leadTimeDays: 8,
      location: 'Aisle B-01',
      dailyRate: 6.4,
    },
    {
      id: makeId('prd', 5, uniqueTag),
      sku: 'EL-PSU-24V',
      name: 'DIN-Rail Power Supply 24V 10A',
      category: 'Electrical',
      supplier: suppliers[0],
      unit: 'pcs',
      costPrice: 980,
      sellingPrice: 1890,
      targetStock: 76,
      reorderLevel: 25,
      maxStockLevel: 120,
      leadTimeDays: 5,
      location: 'Aisle A-05',
      dailyRate: 1.4,
    },
    {
      id: makeId('prd', 6, uniqueTag),
      sku: 'IN-SEN-TH2',
      name: 'Cold-Chain Temp & Humidity Logger',
      category: 'Instruments',
      supplier: suppliers[2],
      unit: 'pcs',
      costPrice: 1650,
      sellingPrice: 3290,
      targetStock: 145,
      reorderLevel: 15,
      maxStockLevel: 80,
      leadTimeDays: 12,
      location: 'Cage C-03',
      dailyRate: 0.35,
    },
    {
      id: makeId('prd', 7, uniqueTag),
      sku: 'SF-GLV-NIT',
      name: 'Cut-Resistant Warehouse Gloves (12-Pack)',
      category: 'Safety',
      supplier: suppliers[0],
      unit: 'pack',
      costPrice: 420,
      sellingPrice: 890,
      targetStock: 58,
      reorderLevel: 24,
      maxStockLevel: 140,
      leadTimeDays: 5,
      location: 'Aisle D-02',
      dailyRate: 2.1,
    },
    {
      id: makeId('prd', 8, uniqueTag),
      sku: 'HW-PRT-THM',
      name: 'Industrial Thermal Label Printer',
      category: 'Hardware',
      supplier: suppliers[2],
      unit: 'pcs',
      costPrice: 4850,
      sellingPrice: 8490,
      targetStock: 19,
      reorderLevel: 10,
      maxStockLevel: 45,
      leadTimeDays: 12,
      location: 'Cage C-02',
      dailyRate: 0.15,
    },
  ];

  // Build chronological events per product so every sale, purchase receipt, and return
  // creates an exact, balanced stock ledger entry.
  const channels = ['wholesale', 'retail', 'online', 'direct'];
  const customers = [
    'Midwest Distribution LLC',
    'Apex Retail Group',
    'Online Storefront',
    'Harborline Logistics',
    'Metro Build Supply',
  ];

  const sales = [];
  let invIdx = 1001;
  let saleCounter = 1;
  let sampleReturnSale = null;

  for (let dayOffset = 40; dayOffset >= 1; dayOffset -= 1) {
    const saleDate = today.subtract(dayOffset, 'day').format('YYYY-MM-DD');
    for (let pIdx = 0; pIdx < productSpecs.length; pIdx++) {
      const p = productSpecs[pIdx];
      // Keep the 8th SKU (HW-PRT-THM) at 2 distinct sale days to demonstrate graceful low-data handling
      const shouldRecord =
        pIdx === productSpecs.length - 1
          ? dayOffset === 20 || dayOffset === 6
          : p.dailyRate >= 3.5 ||
            (p.dailyRate >= 1.2 && (dayOffset + pIdx) % 3 === 0) ||
            (p.dailyRate < 1.2 && (dayOffset + pIdx) % 8 === 0);

      if (!shouldRecord) continue;

      const growthBoost = pIdx < 4 ? 1 + ((40 - dayOffset) / 40) * 0.25 : 1;
      const wave = 0.8 + ((dayOffset * 7 + pIdx * 13) % 5) * 0.11;
      const qty = Math.max(1, Math.round(p.dailyRate * growthBoost * wave));
      const totalRevenue = round2(qty * p.sellingPrice);
      const profit = round2(qty * (p.sellingPrice - p.costPrice));
      const saleId = makeId('sal', saleCounter++, uniqueTag);
      const invoiceNumber = `INV-26-${invIdx++}`;

      const saleDoc = {
        id: saleId,
        ownerId,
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
        notes: 'Historical order record',
        createdAt: dayjs(saleDate).toISOString(),
        updatedAt: dayjs(saleDate).toISOString(),
      };
      sales.push(saleDoc);

      if (!sampleReturnSale && pIdx === 2 && dayOffset <= 15) {
        sampleReturnSale = { sale: saleDoc, spec: p };
      }
    }
  }

  const salesReturns = [];
  if (sampleReturnSale) {
    const returnDate = today.subtract(3, 'day').format('YYYY-MM-DD');
    salesReturns.push({
      id: makeId('ret', 1, uniqueTag),
      ownerId,
      returnNumber: 'RET-26-901',
      saleId: sampleReturnSale.sale.id,
      invoiceNumber: sampleReturnSale.sale.invoiceNumber,
      productId: sampleReturnSale.spec.id,
      productName: sampleReturnSale.spec.name,
      sku: sampleReturnSale.spec.sku,
      customerName: sampleReturnSale.sale.customerName,
      quantity: 1,
      refundAmount: sampleReturnSale.spec.sellingPrice,
      restockToInventory: true,
      reason: 'Customer ordered wrong interface cable; unopened box restocked',
      returnDate,
      createdAt: dayjs(returnDate).toISOString(),
    });
  }

  const purchaseSpecs = [
    {
      product: productSpecs[0],
      supplier: suppliers[0],
      quantity: 60,
      status: 'pending',
      orderDate: today.subtract(2, 'day').format('YYYY-MM-DD'),
      expectedDate: today.add(3, 'day').format('YYYY-MM-DD'),
      receivedDate: '',
      notes: 'Expedited restock for lighting demand.',
    },
    {
      product: productSpecs[3],
      supplier: suppliers[1],
      quantity: 120,
      status: 'pending',
      orderDate: today.subtract(3, 'day').format('YYYY-MM-DD'),
      expectedDate: today.add(5, 'day').format('YYYY-MM-DD'),
      receivedDate: '',
      notes: 'Urgent thermal label replenishment.',
    },
    {
      product: productSpecs[1],
      supplier: suppliers[1],
      quantity: 100,
      status: 'received',
      orderDate: today.subtract(20, 'day').format('YYYY-MM-DD'),
      expectedDate: today.subtract(12, 'day').format('YYYY-MM-DD'),
      receivedDate: today.subtract(12, 'day').format('YYYY-MM-DD'),
      notes: 'Received complete on pallet #14.',
    },
    {
      product: productSpecs[4],
      supplier: suppliers[0],
      quantity: 50,
      status: 'received',
      orderDate: today.subtract(24, 'day').format('YYYY-MM-DD'),
      expectedDate: today.subtract(19, 'day').format('YYYY-MM-DD'),
      receivedDate: today.subtract(19, 'day').format('YYYY-MM-DD'),
      notes: 'Standard monthly replenishment.',
    },
    {
      product: productSpecs[2],
      supplier: suppliers[2],
      quantity: 25,
      status: 'received',
      orderDate: today.subtract(26, 'day').format('YYYY-MM-DD'),
      expectedDate: today.subtract(14, 'day').format('YYYY-MM-DD'),
      receivedDate: today.subtract(14, 'day').format('YYYY-MM-DD'),
      notes: 'Quarterly hardware restock received.',
    },
  ];

  const purchases = purchaseSpecs.map((po, idx) => ({
    id: makeId('po', idx + 1, uniqueTag),
    ownerId,
    orderNumber: `PO-26-40${idx + 1}`,
    supplierId: po.supplier.id,
    supplierName: po.supplier.name,
    productId: po.product.id,
    productName: po.product.name,
    sku: po.product.sku,
    quantity: po.quantity,
    unitCost: po.product.costPrice,
    totalCost: round2(po.quantity * po.product.costPrice),
    status: po.status,
    orderDate: po.orderDate,
    expectedDate: po.expectedDate,
    receivedDate: po.receivedDate,
    notes: po.notes,
    createdAt: dayjs(po.orderDate).toISOString(),
    updatedAt: dayjs(po.receivedDate || po.orderDate).toISOString(),
  }));

  // Reconcile every product's chronological stock ledger
  const movements = [];
  let movCounter = 1;
  const openingDate = today.subtract(45, 'day').format('YYYY-MM-DD');

  const products = productSpecs.map((spec) => {
    const events = [];

    for (const po of purchases) {
      if (po.productId === spec.id && po.status === 'received') {
        events.push({
          date: po.receivedDate || po.orderDate,
          sortOrder: 1,
          type: 'purchase',
          quantityChange: po.quantity,
          referenceType: 'purchase',
          referenceId: po.id,
          reason: `Received ${po.orderNumber} from ${po.supplierName}`,
        });
      }
    }

    for (const s of sales) {
      if (s.productId === spec.id) {
        events.push({
          date: s.saleDate,
          sortOrder: 2,
          type: 'sale',
          quantityChange: -s.quantity,
          referenceType: 'sale',
          referenceId: s.id,
          reason: `Sale ${s.invoiceNumber} (${s.channel})`,
        });
      }
    }

    for (const r of salesReturns) {
      if (r.productId === spec.id && r.restockToInventory) {
        events.push({
          date: r.returnDate,
          sortOrder: 3,
          type: 'return',
          quantityChange: r.quantity,
          referenceType: 'return',
          referenceId: r.id,
          reason: `Return ${r.returnNumber} (${r.invoiceNumber})`,
        });
      }
    }

    events.sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder);

    // Compute minimum intermediate balance relative to opening = 0 so stock never drops below 0
    let runningRel = 0;
    let minRel = 0;
    for (const ev of events) {
      runningRel += ev.quantityChange;
      if (runningRel < minRel) minRel = runningRel;
    }

    const totalNetChange = runningRel;
    const minRequiredOpening = Math.max(0, -minRel);
    const openingStock = Math.max(minRequiredOpening, spec.targetStock - totalNetChange);

    let balance = openingStock;
    movements.push({
      id: makeId('mov', movCounter++, uniqueTag),
      ownerId,
      productId: spec.id,
      productName: spec.name,
      sku: spec.sku,
      type: 'adjustment_in',
      quantityChange: openingStock,
      previousStock: 0,
      newStock: openingStock,
      referenceType: 'manual',
      referenceId: spec.id,
      reason: 'Opening inventory balance',
      movementDate: openingDate,
      createdAt: `${openingDate}T08:00:00.000Z`,
    });

    events.forEach((ev, idx) => {
      const prev = balance;
      const next = prev + ev.quantityChange;
      balance = next;
      const hh = String(9 + (idx % 10)).padStart(2, '0');
      const mm = String((idx * 7) % 60).padStart(2, '0');
      movements.push({
        id: makeId('mov', movCounter++, uniqueTag),
        ownerId,
        productId: spec.id,
        productName: spec.name,
        sku: spec.sku,
        type: ev.type,
        quantityChange: ev.quantityChange,
        previousStock: prev,
        newStock: next,
        referenceType: ev.referenceType,
        referenceId: ev.referenceId,
        reason: ev.reason,
        movementDate: ev.date,
        createdAt: `${ev.date}T${hh}:${mm}:00.000Z`,
      });
    });

    return {
      id: spec.id,
      ownerId,
      sku: spec.sku,
      name: spec.name,
      category: spec.category,
      supplierId: spec.supplier.id,
      supplierName: spec.supplier.name,
      unit: spec.unit,
      costPrice: spec.costPrice,
      sellingPrice: spec.sellingPrice,
      currentStock: balance,
      reorderLevel: spec.reorderLevel,
      maxStockLevel: spec.maxStockLevel,
      leadTimeDays: spec.leadTimeDays,
      location: spec.location,
      imageUrl: '',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const teamMembers = [
    {
      id: makeId('mbr', 1, uniqueTag),
      ownerId,
      name: 'Maya Patel',
      email: 'maya.patel@bangsupply.example',
      role: 'manager',
      department: 'Procurement & Planning',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: makeId('mbr', 2, uniqueTag),
      ownerId,
      name: 'Devon Brooks',
      email: 'devon.brooks@bangsupply.example',
      role: 'staff',
      department: 'Warehouse Fulfillment',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const auditLogs = [
    {
      id: makeId('aud', 1, uniqueTag),
      ownerId,
      actorEmail: email,
      actorRole: role,
      module: 'settings',
      action: 'SEED_WORKSPACE',
      entityId: ownerId,
      summary: `Initialized ${businessName} workspace (${categories.length} categories, ${suppliers.length} suppliers, ${products.length} SKUs, ${sales.length} sales, ${movements.length} ledger entries).`,
      createdAt: nowIso,
    },
  ];

  const profile = {
    uid: ownerId,
    displayName,
    email,
    businessName,
    currency,
    role,
    seededDemo: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    profile,
    categories,
    suppliers,
    products,
    purchases,
    sales,
    salesReturns,
    movements,
    forecasts: [],
    teamMembers,
    auditLogs,
  };
}
