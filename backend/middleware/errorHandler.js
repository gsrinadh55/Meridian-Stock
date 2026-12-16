function notFoundHandler(_req, res) {
  res.status(404).json({ error: "API endpoint not found." });
}
function errorHandler(err, _req, res, _next) {
  const status = typeof err === "object" && err !== null && "status" in err && typeof err.status === "number" ? err.status : 500;
  const message = status < 500 && err instanceof Error ? err.message : "Internal server error while processing your request.";
  if (status >= 500) {
    console.error("Unhandled API Error:", err);
  }
  res.status(status).json({ error: message });
}
export {
  errorHandler,
  notFoundHandler
};
