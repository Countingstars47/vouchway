// TEMPORARY development stand-in for the group's real login middleware.
// It trusts the `x-dev-username` header and is disabled in production.
// When real auth exists, replace this file's body so it sets
// `request.user = { id, username }` from the verified token; the Project
// Showcase code only reads `request.user.username`.
function requireAuth(request, response, next) {
  if (process.env.NODE_ENV === "production") {
    return response
      .status(401)
      .json({ status: "error", message: "Authentication is not configured." });
  }

  const username = String(request.get("x-dev-username") || "")
    .trim()
    .toLowerCase();

  if (!/^[a-z0-9_-]{3,30}$/.test(username)) {
    return response.status(401).json({
      status: "error",
      message: "Missing or invalid x-dev-username header (3-30 letters, digits, - or _).",
    });
  }

  request.user = { username };
  next();
}

module.exports = requireAuth;
