const crypto = require("crypto");

// Uploads a resume PDF to Cloudinary using its REST API (no extra package needed).
// Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in server/.env.

function cloudinaryConfigured() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

// Image URL of the PDF's first page, made by Cloudinary on request.
function firstPagePreview(secureUrl) {
  return secureUrl.replace("/upload/", "/upload/pg_1,w_640,c_limit/").replace(/\.pdf$/i, ".jpg");
}

async function uploadToCloudinary(buffer) {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "vouchway/resumes";
  const signature = crypto
    .createHash("sha1")
    .update(`folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`)
    .digest("hex");

  const form = new FormData();
  form.append("file", `data:application/pdf;base64,${buffer.toString("base64")}`);
  form.append("api_key", CLOUDINARY_API_KEY);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/image/upload`,
    { method: "POST", body: form },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.secure_url) {
    const error = new Error(result?.error?.message || `Cloudinary upload failed (${response.status}).`);
    error.code = "CLOUDINARY_FAILED";
    throw error;
  }
  return {
    storage: "cloudinary",
    url: result.secure_url,
    previewUrl: firstPagePreview(result.secure_url),
    publicId: result.public_id,
  };
}

module.exports = { cloudinaryConfigured, firstPagePreview, uploadToCloudinary };
