const jwt = require("jsonwebtoken");
const User = require("../../models/User");
const { isObjectId } = require("../../utils/commonInput");
const ShowcaseVisit = require("./models/ShowcaseVisit");
const { DAY_MS } = require("./dates");
const { HISTORY_DAYS, summarizeVisits } = require("./stats");
const { fail, handle } = require("./http");

const HALF_HOUR_MS = 30 * 60 * 1000;
const ANONYMOUS_ID = /^[\w-]{8,64}$/;

// The showcase is public, so a missing or expired token just means "not logged in".
async function signedInUser(request) {
  const match = /^Bearer\s+(\S+)$/i.exec(request.get("authorization") || "");
  if (!match || !process.env.JWT_SECRET) return null;
  try {
    const { sub } = jwt.verify(match[1], process.env.JWT_SECRET);
    if (!isObjectId(sub)) return null;
    const user = await User.findById(sub)
      .select("role verificationStatus accountStatus company")
      .populate("company", "name");
    return user?.accountStatus === "active" ? user : null;
  } catch {
    return null;
  }
}

// POST /api/showcase/:username/visit  { visitorId }
const recordVisit = handle(async (request, response) => {
  const owner = await User.findOne({
    username: String(request.params.username).toLowerCase(),
    role: "job_seeker",
    accountStatus: "active",
  }).select("_id");
  if (!owner) return fail(response, 404, "Showcase not found.");

  const viewer = await signedInUser(request);
  // The seeker's own visits are not counted.
  if (viewer && String(viewer._id) === String(owner._id)) {
    return response.json({ status: "ok", counted: false });
  }

  const visitorId = request.body?.visitorId;
  if (!viewer && !(typeof visitorId === "string" && ANONYMOUS_ID.test(visitorId))) {
    return fail(response, 400, "Missing visitor id.");
  }

  const now = new Date();
  const key = {
    owner: owner._id,
    visitorKey: viewer ? `user:${viewer._id}` : `anon:${visitorId}`,
    bucket: Math.floor(now.getTime() / HALF_HOUR_MS),
  };
  const verified = viewer?.role === "referrer" && viewer.verificationStatus === "approved";

  await ShowcaseVisit.init();
  try {
    const result = await ShowcaseVisit.updateOne(
      key,
      {
        $setOnInsert: {
          visitor: viewer?._id,
          loggedIn: Boolean(viewer),
          referrerCompany: verified ? viewer.company?.name || "" : undefined,
          visitedAt: now,
        },
      },
      { upsert: true },
    );
    response.json({ status: "ok", counted: result.upsertedCount === 1 });
  } catch (error) {
    if (error.code !== 11000) throw error;
    response.json({ status: "ok", counted: false });
  }
});

// GET /api/insights  - my showcase visits.
const insights = handle(async (request, response) => {
  const since = new Date(Date.now() - (HISTORY_DAYS + 1) * DAY_MS);
  const [recent, referrerVisits] = await Promise.all([
    ShowcaseVisit.find({ owner: request.user._id, visitedAt: { $gte: since } })
      .select("loggedIn visitedAt")
      .lean(),
    ShowcaseVisit.find({ owner: request.user._id, referrerCompany: { $exists: true, $ne: null } })
      .sort({ visitedAt: -1 })
      .populate("visitor", "fullName jobTitle")
      .lean(),
  ]);

  // One row per referrer, with their latest visit.
  const referrers = new Map();
  for (const visit of referrerVisits) {
    if (!visit.visitor) continue;
    const id = String(visit.visitor._id);
    if (referrers.has(id)) {
      referrers.get(id).visits += 1;
    } else {
      referrers.set(id, {
        _id: id,
        fullName: visit.visitor.fullName,
        jobTitle: visit.visitor.jobTitle || "",
        company: visit.referrerCompany,
        lastVisit: visit.visitedAt,
        visits: 1,
      });
    }
  }

  response.json({ status: "ok", ...summarizeVisits(recent), referrers: [...referrers.values()] });
});

module.exports = { recordVisit, insights };
