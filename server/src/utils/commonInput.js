// Small input helpers for the common workflows (profile, admin, companies).

const OBJECT_ID_PATTERN = /^[\da-f]{24}$/i;

function isObjectId(value) {
  return typeof value === "string" && OBJECT_ID_PATTERN.test(value);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

// Returns { value } or { error }. Empty optional text becomes undefined (cleared).
function readText(body, field, label, { maxLength, required = false }) {
  const value = body[field];

  if (typeof value !== "string") {
    return { error: `${label} must be text.` };
  }

  const trimmedValue = value.trim();
  if (required && trimmedValue.length === 0) {
    return { error: `${label} is required.` };
  }
  if (trimmedValue.length > maxLength) {
    return { error: `${label} must be ${maxLength} characters or fewer.` };
  }

  return { value: trimmedValue || undefined };
}

// Same password rule as registration.
function isValidPassword(password) {
  return (
    typeof password === "string" &&
    [...password].length >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    /\p{L}/u.test(password) &&
    /\p{N}/u.test(password)
  );
}

const PASSWORD_RULE_MESSAGE =
  "Password must be at least 8 characters, include a letter and a number, and be no more than 72 UTF-8 bytes.";

// Same LinkedIn rule as registration.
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

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function logError(message, error) {
  console.error(message, {
    name: error instanceof Error ? error.name : "UnknownError",
    code:
      typeof error?.code === "string" || typeof error?.code === "number"
        ? error.code
        : undefined,
  });
}

module.exports = {
  PASSWORD_RULE_MESSAGE,
  escapeRegex,
  isLinkedInProfile,
  isObjectId,
  isPlainObject,
  isValidPassword,
  logError,
  readText,
};
