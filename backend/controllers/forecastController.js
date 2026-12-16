import {
  portfolioForecastPayloadSchema,
  productForecastPayloadSchema
} from "../validators/schemas.js";
import { forecastPortfolio, forecastSingleProduct } from "../services/forecastingEngine.js";
import { round2 } from "../utils/math.js";
function forecastProductController(req, res) {
  const parsed = productForecastPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid forecast payload.", details: parsed.error.flatten() });
    return;
  }
  const uid = req.user.uid;
  if (parsed.data.product.ownerId !== uid) {
    res.status(403).json({ error: "Forbidden: Product ownership mismatch." });
    return;
  }
  const ownedSales = parsed.data.sales.filter((s) => s.ownerId === uid);
  const result = forecastSingleProduct(parsed.data.product, ownedSales, {
    method: parsed.data.method,
    horizonDays: parsed.data.horizonDays,
    historyDays: parsed.data.historyDays,
    alpha: parsed.data.alpha,
    windowSize: parsed.data.windowSize
  });
  res.json(result);
}
function forecastPortfolioController(req, res) {
  const parsed = portfolioForecastPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid portfolio forecast payload.", details: parsed.error.flatten() });
    return;
  }
  const uid = req.user.uid;
  const ownedProducts = parsed.data.products.filter((p) => p.ownerId === uid);
  const ownedSales = parsed.data.sales.filter((s) => s.ownerId === uid);
  const forecasts = forecastPortfolio(ownedProducts, ownedSales, {
    method: parsed.data.method,
    horizonDays: parsed.data.horizonDays,
    historyDays: parsed.data.historyDays,
    alpha: parsed.data.alpha,
    windowSize: parsed.data.windowSize
  });
  const summary = {
    totalPredictedDemand: forecasts.reduce((a, b) => a + b.predictedTotalDemand, 0),
    totalRecommendedOrderUnits: forecasts.reduce((a, b) => a + b.recommendedReorderQty, 0),
    totalEstimatedProcurementCost: round2(
      forecasts.reduce((a, b) => a + b.estimatedOrderCost, 0)
    ),
    criticalSkuCount: forecasts.filter((f) => f.riskLevel === "critical").length,
    warningSkuCount: forecasts.filter((f) => f.riskLevel === "warning").length,
    overstockSkuCount: forecasts.filter((f) => f.riskLevel === "overstock").length,
    insufficientDataCount: forecasts.filter((f) => !f.hasSufficientData).length
  };
  res.json({ summary, forecasts });
}
export {
  forecastPortfolioController,
  forecastProductController
};
