const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Company = require("../models/Company");
const User = require("../models/User");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORBIDDEN_FIELDS = [
  "accountStatus",
  "emailVerified",
  "verificationStatus",
  "passwordHash",
];
const BCRYPT_ROUNDS = 12;
const DEFAULT_JWT_EXPIRES_IN = "1h";
const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";

function requiredString(body, field, label, maxLength) {
  const value = body[field];

  if (typeof value !== "string" || value.trim().length === 0) {
    return { error: `${label} is required.` };
  }

  const trimmedValue = value.trim();
  if (trimmedValue.length > maxLength) {
    return { error: `${label} must be ${maxLength} characters or fewer.` };
  }

  return { value: trimmedValue };
}

function optionalString(body, field, label, maxLength) {
  if (!Object.prototype.hasOwnProperty.call(body, field)) {
    return { value: undefined };
  }

  const value = body[field];
  if (typeof value !== "string") {
    return { error: `${label} must be a string.` };
  }

  const trimmedValue = value.trim();
  if (trimmedValue.length > maxLength) {
    return { error: `${label} must be ${maxLength} characters or fewer.` };
  }

  return { value: trimmedValue || undefined };
}

function isLinkedInProfile(value) {
  try {
    const url = new URL(value);
    const isLinkedInHost =
      url.hostname === "linkedin.com" || url.hostname === "www.linkedin.com";
    const isProfilePath = /^\/(?:in|pub)\/[^/]+(?:\/|$)/i.test(url.pathname);

    return url.protocol === "https:" && isLinkedInHost && isProfilePath;
  } catch {
    return false;
  }
}

function validateRegistration(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object." };
  }

  const forbiddenField = FORBIDDEN_FIELDS.find((field) =>
    Object.prototype.hasOwnProperty.call(body, field),
  );
  if (forbiddenField) {
    return { error: `${forbiddenField} cannot be set during registration.` };
  }

  const role = body.role === undefined ? "job_seeker" : body.role;
  if (role !== "job_seeker" && role !== "referrer") {
    return { error: "Role must be job_seeker or referrer." };
  }

  const username = requiredString(body, "username", "Username", 30);
  if (username.error) return username;
  const normalizedUsername = username.value.toLowerCase();
  if (normalizedUsername.length < 3) {
    return { error: "Username must be between 3 and 30 characters." };
  }
  if (!/^[a-z0-9_]+$/.test(normalizedUsername)) {
    return {
      error: "Username may contain only letters, numbers, and underscores.",
    };
  }

  const fullName = requiredString(body, "fullName", "Full name", 120);
  if (fullName.error) return fullName;

  const email = requiredString(body, "email", "Email", 254);
  if (email.error) return email;
  const normalizedEmail = email.value.toLowerCase();
  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    return { error: "A valid email address is required." };
  }

  const password = body.password;
  if (typeof password !== "string") {
    return { error: "Password is required." };
  }
  if (
    [...password].length < 8 ||
    Buffer.byteLength(password, "utf8") > 72 ||
    !/\p{L}/u.test(password) ||
    !/\p{N}/u.test(password)
  ) {
    return {
      error:
        "Password must be at least 8 characters, include a letter and a number, and be no more than 72 UTF-8 bytes.",
    };
  }

  const city = optionalString(body, "city", "City", 100);
  if (city.error) return city;
  const phone = optionalString(body, "phone", "Phone", 32);
  if (phone.error) return phone;

  const userFields = {
    fullName: fullName.value,
    username: normalizedUsername,
    email: normalizedEmail,
    role,
  };
  if (city.value) userFields.city = city.value;
  if (phone.value) userFields.phone = phone.value;

  if (role === "job_seeker") {
    const headline = optionalString(body, "headline", "Headline", 200);
    if (headline.error) return headline;
    if (headline.value) userFields.headline = headline.value;

    return { value: { userFields, password } };
  }

  const companyId = requiredString(body, "companyId", "Company ID", 24);
  if (companyId.error) return companyId;
  if (!/^[\da-f]{24}$/i.test(companyId.value)) {
    return { error: "Company ID must be a valid 24-character ObjectId." };
  }

  const jobTitle = requiredString(body, "jobTitle", "Job title", 120);
  if (jobTitle.error) return jobTitle;
  const team = optionalString(body, "team", "Team", 120);
  if (team.error) return team;
  const linkedinProfile = requiredString(
    body,
    "linkedinProfile",
    "LinkedIn profile",
    2048,
  );
  if (linkedinProfile.error) return linkedinProfile;
  if (!isLinkedInProfile(linkedinProfile.value)) {
    return {
      error: "LinkedIn profile must be a valid LinkedIn profile URL.",
    };
  }

  userFields.company = new mongoose.Types.ObjectId(companyId.value);
  userFields.jobTitle = jobTitle.value;
  userFields.linkedinProfile = linkedinProfile.value;
  if (team.value) userFields.team = team.value;

  return { value: { userFields, password } };
}

function logAuthError(error) {
  console.error("Authentication request failed.", {
    name: error instanceof Error ? error.name : "UnknownError",
    code:
      typeof error?.code === "string" || typeof error?.code === "number"
        ? error.code
        : undefined,
  });
}

function getDuplicateUserField(error) {
  const indexedFields = Object.keys(error?.keyPattern || {});
  const duplicateFields =
    indexedFields.length > 0
      ? indexedFields
      : Object.keys(error?.keyValue || {});

  if (duplicateFields.includes("username")) return "username";
  if (duplicateFields.includes("email")) return "email";
  return undefined;
}

function redactLoginDiagnostic(value, sensitiveValues) {
  let diagnostic = String(value);
  const valuesToRedact = sensitiveValues
    .filter((sensitiveValue) => typeof sensitiveValue === "string")
    .filter((sensitiveValue) => sensitiveValue.length > 0)
    .sort((left, right) => right.length - left.length);

  for (const sensitiveValue of valuesToRedact) {
    diagnostic = diagnostic.split(sensitiveValue).join("[REDACTED]");
  }

  return diagnostic
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[MongoDB URI redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[JWT redacted]");
}

function logLoginError(error, sensitiveValues) {
  const isError = error instanceof Error;
  const errorCode =
    typeof error?.code === "string" || typeof error?.code === "number"
      ? error.code
      : undefined;

  console.error("User login failed.", {
    name: isError ? error.name : "UnknownError",
    message: redactLoginDiagnostic(
      isError ? error.message : error,
      sensitiveValues,
    ),
    code:
      errorCode === undefined
        ? undefined
        : redactLoginDiagnostic(errorCode, sensitiveValues),
    stack: isError && error.stack
      ? redactLoginDiagnostic(error.stack, sensitiveValues)
      : undefined,
  });
}

async function registerUser(request, response) {
  const validation = validateRegistration(request.body);
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  const { userFields, password } = validation.value;

  try {
    if (userFields.role === "referrer") {
      const companyExists = await Company.exists({
        _id: userFields.company,
        isActive: true,
      });
      if (!companyExists) {
        return response
          .status(400)
          .json({ message: "Selected company does not exist or is inactive." });
      }
    }

    const existingUsername = await User.exists({
      username: userFields.username,
    });
    if (existingUsername) {
      return response
        .status(409)
        .json({ message: "An account with this username already exists." });
    }

    const existingUser = await User.exists({ email: userFields.email });
    if (existingUser) {
      return response
        .status(409)
        .json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ ...userFields, passwordHash });

    return response.status(201).json({
      message: "Registration successful.",
      user: user.toJSON(),
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicateField = getDuplicateUserField(error);
      const message =
        duplicateField === "username"
          ? "An account with this username already exists."
          : duplicateField === "email"
            ? "An account with this email already exists."
            : "An account with this email or username already exists.";
      return response.status(409).json({ message });
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return response
        .status(400)
        .json({ message: "Registration data is invalid." });
    }

    logAuthError(error);
    return response.status(500).json({
      message: "Unable to complete registration. Please try again.",
    });
  }
}

function validateLogin(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object." };
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    return { error: "Email and password are required." };
  }

  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { error: "A valid email address is required." };
  }

  if (body.password.length === 0) {
    return { error: "Email and password are required." };
  }

  return { value: { email, password: body.password } };
}

async function loginUser(request, response) {
  const validation = validateLogin(request.body);
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  const { email, password } = validation.value;

  if (Buffer.byteLength(password, "utf8") > 72) {
    return response
      .status(401)
      .json({ message: INVALID_CREDENTIALS_MESSAGE });
  }

  let user;
  let token;
  let jwtSecret;

  try {
    user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return response
        .status(401)
        .json({ message: INVALID_CREDENTIALS_MESSAGE });
    }

    if (user.accountStatus !== "active") {
      return response
        .status(403)
        .json({ message: "This account is suspended." });
    }

    jwtSecret = process.env.JWT_SECRET;
    if (typeof jwtSecret !== "string" || Buffer.byteLength(jwtSecret) < 32) {
      console.error("Login JWT configuration is invalid.", {
        reason:
          typeof jwtSecret !== "string" || jwtSecret.length === 0
            ? "JWT_SECRET is missing."
            : "JWT_SECRET is shorter than 32 bytes.",
        byteLength:
          typeof jwtSecret === "string" ? Buffer.byteLength(jwtSecret) : 0,
      });
      return response.status(500).json({
        message: "Authentication service is temporarily unavailable.",
      });
    }

    token = jwt.sign(
      { role: user.role },
      jwtSecret,
      {
        subject: user._id.toString(),
        expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_JWT_EXPIRES_IN,
      },
    );

    return response.status(200).json({
      message: "Login successful.",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    logLoginError(error, [
      email,
      password,
      user?.passwordHash,
      jwtSecret,
      process.env.JWT_SECRET,
      token,
    ]);
    return response.status(500).json({
      message: "Unable to complete login. Please try again.",
    });
  }
}

module.exports = {
  loginUser,
  registerUser,
  validateLogin,
  validateRegistration,
};
