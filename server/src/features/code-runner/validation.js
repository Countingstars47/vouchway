const { LANGUAGES, LIMITS } = require("./constants");

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Checks { language, code } (and an optional customInput for Run). Returns { value } or { error }.
function readCodeBody(body, { allowCustomInput = false } = {}) {
  if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };
  const allowed = new Set(["language", "code", ...(allowCustomInput ? ["customInput"] : [])]);
  const unknown = Object.keys(body).find((key) => !allowed.has(key));
  if (unknown) return { error: `${unknown} cannot be set here.` };

  if (!Object.hasOwn(LANGUAGES, body.language)) {
    return { error: `Language must be one of: ${Object.keys(LANGUAGES).join(", ")}.` };
  }
  if (typeof body.code !== "string" || !body.code.trim()) return { error: "Write some code first." };
  if (Buffer.byteLength(body.code) > LIMITS.codeBytesMax) return { error: "Code must be 64 KB or smaller." };

  const value = { language: body.language, code: body.code.replace(/\r\n?/g, "\n") };
  if (allowCustomInput && body.customInput !== undefined && body.customInput !== null) {
    if (typeof body.customInput !== "string") return { error: "Custom input must be text." };
    if (Buffer.byteLength(body.customInput) > LIMITS.customInputBytesMax) {
      return { error: "Custom input must be 64 KB or smaller." };
    }
    value.customInput = body.customInput.replace(/\r\n?/g, "\n");
  }
  return { value };
}

module.exports = { readCodeBody };
