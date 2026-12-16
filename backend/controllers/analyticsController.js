import dayjs from "dayjs";
import {
  analyticsOverviewPayloadSchema,
  csvExportPayloadSchema
} from "../validators/schemas.js";
import { computeAnalyticsOverview } from "../services/analyticsService.js";
import { buildCsvDocument } from "../utils/csv.js";
function analyticsOverviewController(req, res) {
  const parsed = analyticsOverviewPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid analytics payload.", details: parsed.error.flatten() });
    return;
  }
  const uid = req.user.uid;
  const overview = computeAnalyticsOverview(
    parsed.data.products.filter((p) => p.ownerId === uid),
    parsed.data.sales.filter((s) => s.ownerId === uid),
    parsed.data.salesReturns.filter((r) => r.ownerId === uid),
    parsed.data.purchases.filter((po) => po.ownerId === uid),
    parsed.data.suppliers.filter((s) => s.ownerId === uid),
    parsed.data.daysRange
  );
  res.json(overview);
}
function exportCsvController(req, res) {
  const parsed = csvExportPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid CSV export payload." });
    return;
  }
  const csv = buildCsvDocument(parsed.data.headers, parsed.data.rows);
  const filename = `meridian-${parsed.data.reportType}-${dayjs().format("YYYY-MM-DD")}.csv`;
  res.json({ filename, csv });
}
export {
  analyticsOverviewController,
  exportCsvController
};
