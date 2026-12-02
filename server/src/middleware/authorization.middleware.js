const VALID_ROLES = new Set(["job_seeker", "referrer", "admin"]);

function respondUnauthenticated(response) {
  return response.status(401).json({ message: "Authentication required." });
}

function respondForbidden(response, message) {
  return response.status(403).json({ message });
}

function authorizeRoles(...allowedRoles) {
  if (
    allowedRoles.length === 0 ||
    allowedRoles.some((role) => !VALID_ROLES.has(role))
  ) {
    throw new TypeError("authorizeRoles requires one or more valid roles.");
  }

  const permittedRoles = new Set(allowedRoles);

  return function authorizeRole(request, response, next) {
    if (!request.user) {
      return respondUnauthenticated(response);
    }

    if (request.user.accountStatus === "suspended") {
      return respondForbidden(response, "This account is suspended.");
    }

    if (!permittedRoles.has(request.user.role)) {
      return respondForbidden(
        response,
        "You are not authorized to access this resource.",
      );
    }

    return next();
  };
}

function requireApprovedReferrer(request, response, next) {
  if (!request.user) {
    return respondUnauthenticated(response);
  }

  if (request.user.accountStatus === "suspended") {
    return respondForbidden(response, "This account is suspended.");
  }

  if (request.user.role !== "referrer") {
    return respondForbidden(response, "Referrer access is restricted.");
  }

  if (request.user.verificationStatus !== "approved") {
    return respondForbidden(response, "Approved referrer access is required.");
  }

  return next();
}

module.exports = { authorizeRoles, requireApprovedReferrer };
