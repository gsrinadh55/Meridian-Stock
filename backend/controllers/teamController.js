import { ROLE_PERMISSION_MATRIX } from "../middleware/rbac.js";
import { validateTeamMemberPayloadSchema } from "../validators/schemas.js";
function getRoleMatrixController(req, res) {
  res.json({
    currentUserRole: req.user.role,
    roles: ROLE_PERMISSION_MATRIX
  });
}
function validateTeamMemberController(req, res) {
  const parsed = validateTeamMemberPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid team member details.", details: parsed.error.flatten() });
    return;
  }
  res.json({
    ...parsed.data,
    email: parsed.data.email.toLowerCase()
  });
}
export {
  getRoleMatrixController,
  validateTeamMemberController
};
