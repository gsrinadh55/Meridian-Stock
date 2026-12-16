const ROLE_PERMISSION_MATRIX = [
  {
    role: "owner",
    label: "Owner",
    description: "Full administrative control over catalog, purchasing, financials, team roles, and workspace settings.",
    permissions: [
      "Manage products & categories",
      "Manage suppliers & purchase orders",
      "Record sales & process returns",
      "Adjust stock & view audit logs",
      "Run demand forecasts & export reports",
      "Manage team members & roles",
      "Configure workspace settings"
    ]
  },
  {
    role: "manager",
    label: "Operations Manager",
    description: "Oversees stock replenishment, supplier orders, forecasting, pricing, and sales operations.",
    permissions: [
      "Manage products & categories",
      "Manage suppliers & purchase orders",
      "Record sales & process returns",
      "Adjust stock & view audit logs",
      "Run demand forecasts & export reports"
    ]
  },
  {
    role: "staff",
    label: "Warehouse / Sales Staff",
    description: "Handles daily outbound sales, customer returns, receiving shipments, and cycle counts.",
    permissions: [
      "View products & stock thresholds",
      "Receive pending purchase orders",
      "Record sales & process returns",
      "Submit manual stock adjustments"
    ]
  },
  {
    role: "viewer",
    label: "Analyst / Viewer",
    description: "Read-only visibility across dashboards, forecasts, reports, and audit trails.",
    permissions: [
      "View dashboards & KPIs",
      "Inspect demand forecasts",
      "Export CSV reports",
      "View stock movement ledger"
    ]
  }
];
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: Role '${req.user.role}' does not have permission for this action.`
      });
      return;
    }
    next();
  };
}
export {
  ROLE_PERMISSION_MATRIX,
  requireRole
};
