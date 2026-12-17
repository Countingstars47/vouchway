const mongoose = require("mongoose");

const showcaseVisitSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  // "user:<id>" when logged in, "anon:<random browser id>" otherwise.
  visitorKey: { type: String, required: true },
  // Half-hour number, so reloading the page does not add another visit.
  bucket: { type: Number, required: true },
  visitor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  loggedIn: { type: Boolean, required: true },
  // Saved only for verified referrers, with their company at the time of the visit.
  referrerCompany: { type: String },
  visitedAt: { type: Date, default: Date.now },
});

showcaseVisitSchema.index({ owner: 1, visitorKey: 1, bucket: 1 }, { unique: true });
showcaseVisitSchema.index({ owner: 1, visitedAt: -1 });

module.exports = mongoose.model("ShowcaseVisit", showcaseVisitSchema);
