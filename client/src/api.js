export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");
export const TOKEN_KEY = "vouchway_access_token";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function responseError(response) {
  let responseBody = null;
  try {
    responseBody = await response.json();
  } catch {
    responseBody = null;
  }
  return new ApiError(
    responseBody?.message || "The request could not be completed.",
    response.status,
  );
}

export async function apiRequest(path, { body, token, method = "GET" } = {}) {
  const headers = { Accept: "application/json" };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    throw await responseError(response);
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function apiBlob(path, { token, method = "GET" } = {}) {
  const headers = { Accept: "application/pdf" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
  });
  if (!response.ok) {
    throw await responseError(response);
  }

  const blob = await response.blob();
  if (blob.type !== "application/pdf") {
    throw new ApiError("The server did not return a PDF file.", response.status);
  }
  return blob;
}
