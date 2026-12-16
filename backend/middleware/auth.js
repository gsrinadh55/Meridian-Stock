import { getFirebaseAdminAuth } from "../config/firebaseAdmin.js";
const VALID_ROLES = ["owner", "manager", "staff", "viewer"];
async function requireFirebaseAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or invalid Authorization header." });
      return;
    }
    const token = header.slice("Bearer ".length).trim();
    if (!token || token.length > 8192) {
      res.status(401).json({ error: "Invalid authentication token." });
      return;
    }
    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) {
      res.status(401).json({ error: "Invalid user token." });
      return;
    }
    const tokenRole = decoded.role;
    const resolvedRole = typeof tokenRole === "string" && VALID_ROLES.includes(tokenRole) ? tokenRole : "owner";
    req.user = {
      uid: decoded.uid,
      email: decoded.email ?? "",
      emailVerified: Boolean(decoded.email_verified),
      role: resolvedRole
    };
    next();
  } catch (err) {
    console.error("Auth verification failed:", err instanceof Error ? err.message : "Unknown error");
    res.status(401).json({ error: "Unauthorized: Please sign in again." });
  }
}
export {
  requireFirebaseAuth
};
