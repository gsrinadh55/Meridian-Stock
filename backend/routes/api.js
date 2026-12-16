import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import {
  forecastPortfolioController,
  forecastProductController
} from "../controllers/forecastController.js";
import {
  validateAdjustmentController,
  validateCategoryController,
  validatePurchaseController,
  validateReturnController,
  validateSaleController
} from "../controllers/transactionController.js";
import {
  analyticsOverviewController,
  exportCsvController
} from "../controllers/analyticsController.js";
import {
  getRoleMatrixController,
  validateTeamMemberController
} from "../controllers/teamController.js";
const router = Router();
router.get("/health", (_req, res) => {
  res.json({ ok: true, service: "meridian-stock-api", timestamp: (new Date()).toISOString() });
});
router.use(requireFirebaseAuth);
router.post(
  "/forecast/product",
  requireRole("owner", "manager", "staff", "viewer"),
  forecastProductController
);
router.post(
  "/forecast/portfolio",
  requireRole("owner", "manager", "staff", "viewer"),
  forecastPortfolioController
);
router.post(
  "/analytics/overview",
  requireRole("owner", "manager", "staff", "viewer"),
  analyticsOverviewController
);
router.post(
  "/reports/export-csv",
  requireRole("owner", "manager", "staff", "viewer"),
  exportCsvController
);
router.post(
  "/transactions/validate-sale",
  requireRole("owner", "manager", "staff"),
  validateSaleController
);
router.post(
  "/transactions/validate-return",
  requireRole("owner", "manager", "staff"),
  validateReturnController
);
router.post(
  "/transactions/validate-purchase",
  requireRole("owner", "manager"),
  validatePurchaseController
);
router.post(
  "/transactions/validate-adjustment",
  requireRole("owner", "manager", "staff"),
  validateAdjustmentController
);
router.post(
  "/categories/validate",
  requireRole("owner", "manager"),
  validateCategoryController
);
router.get(
  "/team/roles",
  requireRole("owner", "manager", "staff", "viewer"),
  getRoleMatrixController
);
router.post(
  "/team/validate-member",
  requireRole("owner"),
  validateTeamMemberController
);
export default router;
