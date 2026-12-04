const mongoose = require("mongoose");

// An uploaded resume PDF. Stored on Cloudinary when it is configured (with a
// first-page preview image); otherwise kept in MongoDB so the feature still works.
const referralResumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    originalName: { type: String, required: true, trim: true, maxlength: 150 },
    bytes: { type: Number, required: true, min: 1, max: 2 * 1024 * 1024 },
    storage: { type: String, enum: ["cloudinary", "database"], required: true },
    url: { type: String }, // Cloudinary file URL
    previewUrl: { type: String }, // Cloudinary first-page image
    publicId: { type: String },
    data: { type: Buffer, select: false }, // only when storage is "database"
  },
  { timestamps: true },
);

referralResumeSchema.index({ user: 1, createdAt: -1 });

module.exports =
  mongoose.models.ReferralResume || mongoose.model("ReferralResume", referralResumeSchema);
