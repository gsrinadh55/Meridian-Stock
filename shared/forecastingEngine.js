import dayjs from 'dayjs';
import { computeStdDev, round2 } from './math.js';

const MIN_ACTIVE_SALE_DAYS = 3;

function buildDailyDemandMap(sales, productId, historyDays, referenceDate) {
  const startDate = referenceDate.subtract(historyDays - 1, 'day');
  const map = new Map();
  for (let i = 0; i < historyDays; i++) {
    map.set(startDate.add(i, 'day').format('YYYY-MM-DD'), 0);
  }
  for (const sale of sales) {
    if (sale.productId !== productId) continue;
    const key = dayjs(sale.saleDate).format('YYYY-MM-DD');
    if (map.has(key)) {
      map.set(key, (map.get(key) ?? 0) + Number(sale.quantity || 0));
    }
  }
  const dates = Array.from(map.keys());
  const values = dates.map((d) => map.get(d) ?? 0);
  return { dates, values };
}

function computeSMA(values, windowSize) {
  const slice = values.slice(-Math.min(windowSize, values.length));
  if (slice.length === 0) return 0;
  return slice.reduce((acc, v) => acc + v, 0) / slice.length;
}

function computeWMA(values, windowSize) {
  const slice = values.slice(-Math.min(windowSize, values.length));
  if (slice.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (let i = 0; i < slice.length; i++) {
    const w = i + 1;
    weightedSum += slice[i] * w;
    totalWeight += w;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

function computeSES(values, alpha) {
  if (values.length === 0) return { forecast: 0, fitted: [] };
  const initialWindow = Math.min(7, values.length);
  let level =
    values.slice(0, initialWindow).reduce((a, b) => a + b, 0) / Math.max(1, initialWindow);
  const fitted = [];
  for (let i = 0; i < values.length; i++) {
    fitted.push(level);
    level = alpha * values[i] + (1 - alpha) * level;
  }
  return { forecast: Math.max(0, level), fitted };
}

function computeLinearRegression(values) {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0 };
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n };
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function computeDayOfWeekSeasonality(dates, values) {
  const sums = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  const overallMean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
  if (overallMean <= 0.05 || values.length < 21) {
    return [1, 1, 1, 1, 1, 1, 1];
  }
  for (let i = 0; i < dates.length; i++) {
    const dow = dayjs(dates[i]).day();
    sums[dow] += values[i];
    counts[dow] += 1;
  }
  return sums.map((s, idx) => {
    if (counts[idx] === 0) return 1;
    const rawRatio = s / counts[idx] / overallMean;
    const damped = 0.65 * rawRatio + 0.35 * 1;
    return Math.max(0.75, Math.min(1.3, damped));
  });
}

export function classifyVelocity(avgDailyDemand, unitsSold30d) {
  if (unitsSold30d <= 0 || avgDailyDemand <= 0.01) return 'dead';
  if (avgDailyDemand >= 2.5 || unitsSold30d >= 75) return 'fast';
  if (avgDailyDemand >= 0.7 || unitsSold30d >= 20) return 'medium';
  return 'slow';
}

export function forecastSingleProduct(product, sales, options, abcClass = 'B') {
  const historyDays = Math.min(180, Math.max(14, options.historyDays ?? 60));
  const horizonDays = Math.min(180, Math.max(7, options.horizonDays ?? 30));
  const alpha = Math.min(0.85, Math.max(0.1, options.alpha ?? 0.3));
  const windowSize = Math.min(30, Math.max(5, options.windowSize ?? 14));
  const currentStock = Math.max(0, Number(product.currentStock) || 0);
  const reorderLevel = Math.max(0, Number(product.reorderLevel) || 0);
  const maxStockLevel = Math.max(1, Number(product.maxStockLevel) || 1);
  const costPrice = Math.max(0, Number(product.costPrice) || 0);
  const sellingPrice = Math.max(0, Number(product.sellingPrice) || 0);
  const leadTimeDays = Math.max(1, Number(product.leadTimeDays) || 7);

  const today = dayjs().startOf('day');
  const { dates, values } = buildDailyDemandMap(sales, product.id, historyDays, today);
  const totalHistoricalUnits = values.reduce((a, b) => a + b, 0);
  const activeSaleDays = values.filter((v) => v > 0).length;

  const chartPoints = [];
  const chartHistoryStart = Math.max(0, dates.length - 30);
  for (let i = chartHistoryStart; i < dates.length; i++) {
    chartPoints.push({
      date: dates[i],
      label: dayjs(dates[i]).format('MMM D'),
      actual: round2(values[i]),
      forecast: null,
      lowerBound: null,
      upperBound: null,
      projectedStock: i === dates.length - 1 ? currentStock : null,
    });
  }

  if (activeSaleDays < MIN_ACTIVE_SALE_DAYS || totalHistoricalUnits === 0) {
    const isOut = currentStock === 0;
    const isLow = currentStock <= reorderLevel;
    const isOver = currentStock > maxStockLevel;
    const riskLevel = isOut ? 'critical' : isLow ? 'warning' : isOver ? 'overstock' : 'healthy';
    const fallbackReorderQty = isLow ? Math.max(0, maxStockLevel - currentStock) : 0;
    const insufficientDataReason = `Insufficient historical sales data: found ${activeSaleDays} active sale day(s) over the last ${historyDays} days (minimum ${MIN_ACTIVE_SALE_DAYS} distinct sale days required for statistical forecasting). Record more sales to unlock demand projections.`;
    return {
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      category: product.category,
      supplierId: product.supplierId || '',
      supplierName: product.supplierName || '',
      currentStock,
      reorderLevel,
      maxStockLevel,
      leadTimeDays,
      costPrice,
      sellingPrice,
      method: options.method || 'ensemble',
      horizonDays,
      historyDaysAnalyzed: historyDays,
      activeSaleDays,
      hasSufficientData: false,
      insufficientDataReason,
      totalHistoricalUnits,
      avgDailyDemand: 0,
      demandStdDev: 0,
      predictedTotalDemand: 0,
      safetyStock: 0,
      dynamicReorderPoint: reorderLevel,
      economicOrderQty: 0,
      recommendedReorderQty: fallbackReorderQty,
      estimatedOrderCost: round2(fallbackReorderQty * costPrice),
      daysUntilStockout: 999,
      stockoutDate: null,
      riskLevel,
      velocityClass: totalHistoricalUnits === 0 ? 'dead' : 'slow',
      abcClass,
      trendDirection: 'stable',
      trendPercent: 0,
      confidenceScore: 0,
      recommendation: isLow
        ? `Statistical forecast paused due to limited history (${activeSaleDays} sale day(s)), but current stock (${currentStock}) is at or below manual reorder threshold (${reorderLevel}).`
        : insufficientDataReason,
      series: chartPoints,
    };
  }

  const sma = computeSMA(values, windowSize);
  const wma = computeWMA(values, windowSize);
  const ses = computeSES(values, alpha);
  const ols = computeLinearRegression(values);
  const seasonality = computeDayOfWeekSeasonality(dates, values);
  const mid = Math.floor(values.length / 2);
  const firstHalfMean = values.slice(0, mid).reduce((a, b) => a + b, 0) / Math.max(1, mid);
  const secondHalfMean =
    values.slice(mid).reduce((a, b) => a + b, 0) / Math.max(1, values.length - mid);

  let trendPercent = 0;
  if (firstHalfMean > 0.05) {
    trendPercent = round2(((secondHalfMean - firstHalfMean) / firstHalfMean) * 100);
    trendPercent = Math.max(-95, Math.min(250, trendPercent));
  } else if (secondHalfMean > 0.1) {
    trendPercent = 100;
  }
  const trendDirection = trendPercent >= 8 ? 'rising' : trendPercent <= -8 ? 'declining' : 'stable';
  const rawMean = totalHistoricalUnits / Math.max(1, values.length);
  const demandStdDev = round2(computeStdDev(values, rawMean));

  if (chartPoints.length > 0) {
    chartPoints[chartPoints.length - 1].forecast = chartPoints[chartPoints.length - 1].actual;
  }

  const futurePredictions = [];
  let runningStock = currentStock;
  for (let step = 1; step <= horizonDays; step++) {
    const targetDate = today.add(step, 'day');
    const dowFactor = seasonality[targetDate.day()];
    const olsStep = Math.max(0, ols.intercept + ols.slope * (values.length - 1 + step));
    let baseDaily = 0;
    switch (options.method) {
      case 'moving_average':
        baseDaily = sma;
        break;
      case 'weighted_moving_average':
        baseDaily = wma;
        break;
      case 'exponential_smoothing':
        baseDaily = ses.forecast;
        break;
      case 'linear_trend':
        baseDaily = olsStep;
        break;
      case 'ensemble':
      default:
        baseDaily =
          0.35 * wma +
          0.4 * ses.forecast +
          0.25 * Math.min(olsStep, Math.max(wma, ses.forecast) * 1.6 + 0.5);
        break;
    }
    const dailyForecast = Math.max(0, round2(baseDaily * dowFactor));
    futurePredictions.push(dailyForecast);
    const uncertainty = Math.max(
      dailyForecast * 0.15,
      demandStdDev * 0.55 * Math.sqrt(1 + step / 30),
    );
    const lower = Math.max(0, round2(dailyForecast - uncertainty));
    const upper = round2(dailyForecast + uncertainty);
    runningStock = Math.max(0, round2(runningStock - dailyForecast));
    chartPoints.push({
      date: targetDate.format('YYYY-MM-DD'),
      label: targetDate.format('MMM D'),
      actual: null,
      forecast: dailyForecast,
      lowerBound: lower,
      upperBound: upper,
      projectedStock: runningStock,
    });
  }

  const predictedTotalDemand = Math.ceil(futurePredictions.reduce((a, b) => a + b, 0));
  const avgDailyDemand = round2(predictedTotalDemand / Math.max(1, horizonDays));
  const safetyStock = Math.ceil(1.65 * demandStdDev * Math.sqrt(leadTimeDays));
  const dynamicReorderPoint = Math.max(
    reorderLevel,
    Math.ceil(avgDailyDemand * leadTimeDays + safetyStock),
  );
  const annualDemand = avgDailyDemand * 365;
  const holdingCostPerUnit = Math.max(0.5, costPrice * 0.2);
  const orderingCost = 35;
  const rawEoq =
    annualDemand > 0 ? Math.ceil(Math.sqrt((2 * annualDemand * orderingCost) / holdingCostPerUnit)) : 0;
  const economicOrderQty = Math.min(maxStockLevel, Math.max(0, rawEoq));
  const targetCoverageDemand = Math.ceil(
    avgDailyDemand * (leadTimeDays + Math.min(horizonDays, 30)) + safetyStock,
  );
  const maxHeadroom = Math.max(0, maxStockLevel - currentStock);

  let recommendedReorderQty = 0;
  if (currentStock <= dynamicReorderPoint || currentStock < predictedTotalDemand) {
    const idealOrder = Math.max(targetCoverageDemand - currentStock, economicOrderQty);
    recommendedReorderQty = Math.max(
      0,
      Math.min(Math.ceil(idealOrder), maxHeadroom || Math.ceil(idealOrder)),
    );
  }

  const daysUntilStockout =
    avgDailyDemand > 0.01 ? Math.floor(currentStock / avgDailyDemand) : 999;
  const stockoutDate =
    daysUntilStockout < 365 ? today.add(daysUntilStockout, 'day').format('YYYY-MM-DD') : null;

  let riskLevel = 'healthy';
  if (currentStock === 0 || daysUntilStockout <= leadTimeDays) {
    riskLevel = 'critical';
  } else if (currentStock <= dynamicReorderPoint || daysUntilStockout <= leadTimeDays * 2) {
    riskLevel = 'warning';
  } else if (currentStock > maxStockLevel || (avgDailyDemand > 0 && daysUntilStockout > 120)) {
    riskLevel = 'overstock';
  }

  const last30Units = values.slice(-30).reduce((a, b) => a + b, 0);
  const velocityClass = classifyVelocity(avgDailyDemand, last30Units);
  const coverageFactor = Math.min(1, activeSaleDays / 18);
  const cv = rawMean > 0.05 ? demandStdDev / rawMean : 2;
  const stabilityFactor = Math.max(0.2, 1 - Math.min(1.5, cv) * 0.45);
  const confidenceScore = Math.round(
    Math.min(96, Math.max(35, (coverageFactor * 0.55 + stabilityFactor * 0.45) * 100)),
  );

  let recommendation = 'Stock level is balanced against projected demand.';
  if (riskLevel === 'critical') {
    recommendation = `Urgent restock needed: projected stockout in ${daysUntilStockout} day(s), inside the ${leadTimeDays}-day supplier lead time. Order ${recommendedReorderQty} ${product.unit || 'units'} immediately.`;
  } else if (riskLevel === 'warning') {
    recommendation = `Approaching reorder threshold (${dynamicReorderPoint} ${product.unit || 'units'}). Plan a replenishment order of ${recommendedReorderQty} ${product.unit || 'units'} within ${Math.max(1, daysUntilStockout - leadTimeDays)} days.`;
  } else if (riskLevel === 'overstock') {
    recommendation = `Overstocked relative to current velocity (${daysUntilStockout >= 365 ? '365+' : daysUntilStockout} days of cover). Hold reorders and consider promotional markdowns.`;
  } else if (velocityClass === 'dead') {
    recommendation = 'No sales recorded in the past 30 days. Review SKU visibility or liquidate excess inventory.';
  }

  return {
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    category: product.category,
    supplierId: product.supplierId || '',
    supplierName: product.supplierName || '',
    currentStock,
    reorderLevel,
    maxStockLevel,
    leadTimeDays,
    costPrice,
    sellingPrice,
    method: options.method || 'ensemble',
    horizonDays,
    historyDaysAnalyzed: historyDays,
    activeSaleDays,
    hasSufficientData: true,
    insufficientDataReason: null,
    totalHistoricalUnits,
    avgDailyDemand,
    demandStdDev,
    predictedTotalDemand,
    safetyStock,
    dynamicReorderPoint,
    economicOrderQty,
    recommendedReorderQty,
    estimatedOrderCost: round2(recommendedReorderQty * costPrice),
    daysUntilStockout,
    stockoutDate,
    riskLevel,
    velocityClass,
    abcClass,
    trendDirection,
    trendPercent,
    confidenceScore,
    recommendation,
    series: chartPoints,
  };
}

export function forecastPortfolio(products, sales, options) {
  const cutoff30 = dayjs().subtract(30, 'day').format('YYYY-MM-DD');
  const revenueByProduct = new Map();
  for (const s of sales) {
    if (s.saleDate >= cutoff30) {
      revenueByProduct.set(
        s.productId,
        (revenueByProduct.get(s.productId) ?? 0) + (Number(s.totalRevenue) || 0),
      );
    }
  }
  const totalRevenue = Array.from(revenueByProduct.values()).reduce((a, b) => a + b, 0);
  const sortedByRev = [...products].sort(
    (a, b) => (revenueByProduct.get(b.id) ?? 0) - (revenueByProduct.get(a.id) ?? 0),
  );
  const abcMap = new Map();
  let cumulative = 0;
  for (const p of sortedByRev) {
    const rev = revenueByProduct.get(p.id) ?? 0;
    cumulative += rev;
    const share = totalRevenue > 0 ? cumulative / totalRevenue : 1;
    if (rev > 0 && share <= 0.8) {
      abcMap.set(p.id, 'A');
    } else if (rev > 0 && share <= 0.95) {
      abcMap.set(p.id, 'B');
    } else {
      abcMap.set(p.id, 'C');
    }
  }
  return products
    .filter((p) => p.status !== 'discontinued')
    .map((p) => forecastSingleProduct(p, sales, options, abcMap.get(p.id) ?? 'C'))
    .sort((a, b) => {
      const rank = { critical: 0, warning: 1, overstock: 2, healthy: 3 };
      if (rank[a.riskLevel] !== rank[b.riskLevel]) return rank[a.riskLevel] - rank[b.riskLevel];
      return a.daysUntilStockout - b.daysUntilStockout;
    });
}

export function summarizePortfolioForecast(forecasts) {
  return {
    totalPredictedDemand: forecasts.reduce((a, b) => a + b.predictedTotalDemand, 0),
    totalRecommendedOrderUnits: forecasts.reduce((a, b) => a + b.recommendedReorderQty, 0),
    totalEstimatedProcurementCost: round2(
      forecasts.reduce((a, b) => a + b.estimatedOrderCost, 0),
    ),
    criticalSkuCount: forecasts.filter((f) => f.riskLevel === 'critical').length,
    warningSkuCount: forecasts.filter((f) => f.riskLevel === 'warning').length,
    overstockSkuCount: forecasts.filter((f) => f.riskLevel === 'overstock').length,
    insufficientDataCount: forecasts.filter((f) => !f.hasSufficientData).length,
  };
}
