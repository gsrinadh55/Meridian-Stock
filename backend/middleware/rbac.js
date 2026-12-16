import { ROLE_PERMISSION_MATRIX } from '../../shared/roles.js';

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: Role '${req.user.role}' does not have permission for this action.`,
      });
      return;
    }
    next();
  };
}

export { ROLE_PERMISSION_MATRIX, requireRole };
