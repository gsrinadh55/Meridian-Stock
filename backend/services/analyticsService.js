import dayjs from "dayjs";
import { round2 } from "../utils/math.js";
import { classifyVelocity, forecastPortfolio } from "./forecastingEngine.js";
function computeAnalyticsOverview(products, sales, salesReturns, purchases, suppliers, daysRange = 30) {
  const today = dayjs().startOf("day");
  const windowDays = Math.min(180, Math.max(7, daysRange));
  const cutoffDate = today.subtract(windowDays - 1, "day").format("YYYY-MM-DD");
  const activeProducts = products.filter((p) => p.status !== "discontinued");
  const totalUnitsInStock = activeProducts.reduce((acc, p) => acc + p.currentStock, 0);
  const inventoryCostValue = round2(
    activeProducts.reduce((acc, p) => acc + p.currentStock * p.costPrice, 0)
  );
  const inventoryRetailValue = round2(
    activeProducts.reduce((acc, p) => acc + p.currentStock * p.sellingPrice, 0)
  );
  const potentialMargin = round2(inventoryRetailValue - inventoryCostValue);
  const windowSales = sales.filter((s) => s.saleDate >= cutoffDate);
  const windowReturns = salesReturns.filter((r) => r.returnDate >= cutoffDate);
  const refundsTotal30d = round2(windowReturns.reduce((acc, r) => acc + r.refundAmount, 0));
  const returnsCount30d = windowReturns.length;
  const grossRevenue30d = windowSales.reduce((acc, s) => acc + s.totalRevenue, 0);
  const revenue30d = round2(Math.max(0, grossRevenue30d - refundsTotal30d));
  const profit30d = round2(windowSales.reduce((acc, s) => acc + s.profit, 0) - refundsTotal30d * 0.45);
  const unitsSold30d = windowSales.reduce((acc, s) => acc + s.quantity, 0);
  const cogs30d = windowSales.reduce((acc, s) => acc + s.quantity * s.unitCost, 0);
  const annualizedCogs = cogs30d * (365 / windowDays);
  const inventoryTurnover = inventoryCostValue > 0 ? round2(annualizedCogs / inventoryCostValue) : 0;
  const pendingPurchases = purchases.filter((po) => po.status === "pending");
  const pendingPurchaseValue = round2(
    pendingPurchases.reduce((acc, po) => acc + po.totalCost, 0)
  );
  const forecasts = forecastPortfolio(activeProducts, sales, {
    method: "ensemble",
    horizonDays: 30,
    historyDays: 60
  });
  const forecastMap = new Map(forecasts.map((f) => [f.productId, f]));
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let overstockCount = 0;
  const alerts = [];
  for (const p of activeProducts) {
    const fc = forecastMap.get(p.id);
    const avgDaily = fc?.avgDailyDemand ?? 0;
    const daysLeft = fc?.daysUntilStockout ?? 999;
    const recommendedQty = fc?.recommendedReorderQty ?? Math.max(0, p.maxStockLevel - p.currentStock);
    if (p.currentStock === 0) {
      outOfStockCount += 1;
      lowStockCount += 1;
      alerts.push({
        id: `alert-${p.id}`,
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        category: p.category,
        supplierName: p.supplierName || "Unassigned",
        severity: "critical",
        currentStock: 0,
        reorderLevel: p.reorderLevel,
        maxStockLevel: p.maxStockLevel,
        avgDailyDemand: avgDaily,
        daysUntilStockout: 0,
        recommendedOrderQty: Math.max(recommendedQty, p.reorderLevel * 2),
        message: "Out of stock. Immediate replenishment required to restore sales."
      });
    } else if (p.currentStock <= p.reorderLevel || fc?.hasSufficientData && daysLeft <= p.leadTimeDays) {
      lowStockCount += 1;
      const severity = fc?.hasSufficientData && daysLeft <= p.leadTimeDays ? "critical" : "warning";
      alerts.push({
        id: `alert-${p.id}`,
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        category: p.category,
        supplierName: p.supplierName || "Unassigned",
        severity,
        currentStock: p.currentStock,
        reorderLevel: p.reorderLevel,
        maxStockLevel: p.maxStockLevel,
        avgDailyDemand: avgDaily,
        daysUntilStockout: daysLeft,
        recommendedOrderQty: recommendedQty,
        message: severity === "critical" ? `Projected stockout in ${daysLeft}d (supplier lead time is ${p.leadTimeDays}d).` : `Stock (${p.currentStock}) is at or below reorder threshold (${p.reorderLevel}).`
      });
    } else if (p.currentStock > p.maxStockLevel || avgDaily > 0 && daysLeft > 120) {
      overstockCount += 1;
      alerts.push({
        id: `alert-${p.id}`,
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        category: p.category,
        supplierName: p.supplierName || "Unassigned",
        severity: "overstock",
        currentStock: p.currentStock,
        reorderLevel: p.reorderLevel,
        maxStockLevel: p.maxStockLevel,
        avgDailyDemand: avgDaily,
        daysUntilStockout: daysLeft,
        recommendedOrderQty: 0,
        message: `Excess inventory (${p.currentStock} ${p.unit} vs max ${p.maxStockLevel}). Pause reorders.`
      });
    }
  }
  alerts.sort((a, b) => {
    const order = { critical: 0, warning: 1, overstock: 2 };
    if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
    return a.daysUntilStockout - b.daysUntilStockout;
  });
  const trendMap = new Map();
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = today.subtract(i, "day");
    const key = d.format("YYYY-MM-DD");
    trendMap.set(key, {
      date: key,
      label: d.format("MMM D"),
      revenue: 0,
      profit: 0,
      unitsSold: 0,
      purchaseSpend: 0
    });
  }
  for (const s of windowSales) {
    const key = dayjs(s.saleDate).format("YYYY-MM-DD");
    const bucket = trendMap.get(key);
    if (bucket) {
      bucket.revenue = round2(bucket.revenue + s.totalRevenue);
      bucket.profit = round2(bucket.profit + s.profit);
      bucket.unitsSold += s.quantity;
    }
  }
  for (const po of purchases) {
    if (po.status === "cancelled") continue;
    const key = dayjs(po.orderDate).format("YYYY-MM-DD");
    const bucket = trendMap.get(key);
    if (bucket) {
      bucket.purchaseSpend = round2(bucket.purchaseSpend + po.totalCost);
    }
  }
  const catMap = new Map();
  const productCategoryMap = new Map(products.map((p) => [p.id, p.category]));
  for (const p of activeProducts) {
    const cur = catMap.get(p.category) ?? {
      category: p.category,
      skuCount: 0,
      stockValue: 0,
      revenue30d: 0,
      unitsInStock: 0
    };
    cur.skuCount += 1;
    cur.stockValue = round2(cur.stockValue + p.currentStock * p.costPrice);
    cur.unitsInStock += p.currentStock;
    catMap.set(p.category, cur);
  }
  for (const s of windowSales) {
    const cat = productCategoryMap.get(s.productId) ?? "Uncategorized";
    const cur = catMap.get(cat) ?? {
      category: cat,
      skuCount: 0,
      stockValue: 0,
      revenue30d: 0,
      unitsInStock: 0
    };
    cur.revenue30d = round2(cur.revenue30d + s.totalRevenue);
    catMap.set(cat, cur);
  }
  const channels = ["retail", "wholesale", "online", "direct"];
  const channelBreakdown = channels.map((ch) => {
    const matched = windowSales.filter((s) => s.channel === ch);
    return {
      channel: ch,
      revenue: round2(matched.reduce((a, b) => a + b.totalRevenue, 0)),
      orders: matched.length,
      units: matched.reduce((a, b) => a + b.quantity, 0)
    };
  });
  const velocityRanking = activeProducts.map((p) => {
    const pSales = windowSales.filter((s) => s.productId === p.id);
    const units = pSales.reduce((a, b) => a + b.quantity, 0);
    const rev = round2(pSales.reduce((a, b) => a + b.totalRevenue, 0));
    const prof = round2(pSales.reduce((a, b) => a + b.profit, 0));
    const fc = forecastMap.get(p.id);
    const avgDaily = round2(units / Math.max(1, windowDays));
    const turnoverRate = p.currentStock > 0 ? round2(units * (365 / windowDays) / p.currentStock) : units > 0 ? 12 : 0;
    const stockStatus = fc?.riskLevel ?? (p.currentStock <= p.reorderLevel ? "critical" : p.currentStock > p.maxStockLevel ? "overstock" : "healthy");
    return {
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      category: p.category,
      currentStock: p.currentStock,
      unitsSold30d: units,
      revenue30d: rev,
      profit30d: prof,
      avgDailyDemand: avgDaily,
      turnoverRate,
      velocityClass: classifyVelocity(avgDaily, units),
      abcClass: fc?.abcClass ?? "C",
      stockStatus
    };
  }).sort((a, b) => b.unitsSold30d - a.unitsSold30d);
  const supplierPerformance = suppliers.map((sup) => {
    const supPos = purchases.filter((po) => po.supplierId === sup.id);
    const received = supPos.filter((po) => po.status === "received").length;
    const pending = supPos.filter((po) => po.status === "pending").length;
    const nonCancelled = supPos.filter((po) => po.status !== "cancelled");
    const spend = round2(nonCancelled.reduce((a, b) => a + b.totalCost, 0));
    const skuCount = activeProducts.filter((p) => p.supplierId === sup.id).length;
    const fulfillmentRate = nonCancelled.length > 0 ? Math.round(received / nonCancelled.length * 100) : 100;
    return {
      supplierId: sup.id,
      supplierName: sup.name,
      rating: sup.rating,
      leadTimeDays: sup.leadTimeDays,
      status: sup.status,
      skuCount,
      totalOrders: supPos.length,
      receivedOrders: received,
      pendingOrders: pending,
      totalSpend: spend,
      fulfillmentRate
    };
  }).sort((a, b) => b.totalSpend - a.totalSpend);
  return {
    kpis: {
      totalProducts: activeProducts.length,
      totalUnitsInStock,
      inventoryCostValue,
      inventoryRetailValue,
      potentialMargin,
      revenue30d,
      profit30d,
      unitsSold30d,
      returnsCount30d,
      refundsTotal30d,
      lowStockCount,
      outOfStockCount,
      overstockCount,
      pendingPurchaseCount: pendingPurchases.length,
      pendingPurchaseValue,
      inventoryTurnover
    },
    dailyTrends: Array.from(trendMap.values()),
    categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.stockValue - a.stockValue),
    channelBreakdown,
    velocityRanking,
    alerts,
    supplierPerformance
  };
}
export {
  computeAnalyticsOverview
};
