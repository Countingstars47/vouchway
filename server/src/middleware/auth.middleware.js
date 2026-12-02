const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const USER_FIELDS =
  "_id fullName username role accountStatus verificationStatus";
const UNAUTHORIZED_MESSAGE = "Authentication required.";

function respondUnauthorized(response) {
  return response.status(401).json({ message: UNAUTHORIZED_MESSAGE });
}

function logUserLookupError(error) {
  console.error("Authenticated user lookup failed.", {
    name: error instanceof Error ? error.name : "UnknownError",
    code: Number.isInteger(error?.code) ? error.code : undefined,
  });
}

async function authenticateToken(request, response, next) {
  const authorization = request.get("authorization");
  const match =
    typeof authorization === "string"
      ? /^Bearer\s+(\S+)$/i.exec(authorization)
      : null;

  if (!match) {
    return respondUnauthorized(response);
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (typeof jwtSecret !== "string" || Buffer.byteLength(jwtSecret) < 32) {
    return response.status(500).json({
      message: "Authentication service is temporarily unavailable.",
    });
  }

  let payload;
  try {
    payload = jwt.verify(match[1], jwtSecret);
  } catch {
    return respondUnauthorized(response);
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    !/^[\da-f]{24}$/i.test(payload.sub) ||
    !mongoose.Types.ObjectId.isValid(payload.sub)
  ) {
    return respondUnauthorized(response);
  }

  try {
    const user = await User.findById(payload.sub).select(USER_FIELDS);

    if (!user) {
      return respondUnauthorized(response);
    }

    if (user.accountStatus !== "active") {
      return response.status(403).json({
        message: "This account is suspended.",
      });
    }

    request.user = {
      _id: user._id.toString(),
      fullName: user.fullName,
      username: user.username,
      role: user.role,
      verificationStatus: user.verificationStatus,
    };

    return next();
  } catch (error) {
    logUserLookupError(error);
    return response.status(500).json({
      message: "Unable to authenticate request. Please try again.",
    });
  }
}

module.exports = { authenticateToken };
