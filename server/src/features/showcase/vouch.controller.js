const Company = require("../../models/Company");
const Project = require("../../models/Project");
const User = require("../../models/User");
const { escapeRegex, isObjectId } = require("../../utils/commonInput");
const Vouch = require("./models/Vouch");
const VouchQuota = require("./models/VouchQuota");
const { dhakaMonth } = require("./dates");
const { fail, handle } = require("./http");

const { LIMITS, RELATIONSHIPS } = Vouch;
const VERIFIED = { role: "referrer", verificationStatus: "approved", accountStatus: "active" };
const PERSON = "fullName username headline jobTitle company role verificationStatus accountStatus";

const isVerified = (user) =>
  Boolean(user) &&
  user.role === "referrer" &&
  user.verificationStatus === "approved" &&
  user.accountStatus === "active";

const populateReferrer = { path: "referrer", select: PERSON, populate: { path: "company", select: "name" } };

function referrerView(referrer) {
  return {
    _id: referrer._id,
    fullName: referrer.fullName,
    jobTitle: referrer.jobTitle || "",
    company: referrer.company?.name || "",
  };
}

// Vouches given this month, by referrer id.
async function givenThisMonth(referrerIds) {
  const rows = await VouchQuota.find({ referrer: { $in: referrerIds }, month: dhakaMonth() }).lean();
  return new Map(rows.map((row) => [String(row.referrer), row.count]));
}

// ---------- job seeker ----------

// GET /api/vouches/referrers?q=  - verified referrers by name or company.
const searchReferrers = handle(async (request, response) => {
  const query = typeof request.query.q === "string" ? request.query.q.trim().slice(0, 80) : "";
  if (query.length < 2) return response.json({ status: "ok", referrers: [] });

  const pattern = new RegExp(escapeRegex(query), "i");
  const companies = await Company.find({ name: pattern }).select("_id");
  const referrers = await User.find({
    ...VERIFIED,
    $or: [{ fullName: pattern }, { company: { $in: companies.map((company) => company._id) } }],
  })
    .select(PERSON)
    .populate("company", "name")
    .sort({ fullName: 1 })
    .limit(20);

  const given = await givenThisMonth(referrers.map((referrer) => referrer._id));
  response.json({
    status: "ok",
    referrers: referrers.map((referrer) => ({
      ...referrerView(referrer),
      full: (given.get(String(referrer._id)) || 0) >= LIMITS.maxPerMonth,
    })),
  });
});

// GET /api/vouches  - everything I have asked for.
const listMine = handle(async (request, response) => {
  const vouches = await Vouch.find({ seeker: request.user._id })
    .sort({ createdAt: -1 })
    .populate(populateReferrer);

  response.json({
    status: "ok",
    limits: LIMITS,
    pending: vouches.filter((vouch) => vouch.status === "pending").length,
    vouches: vouches.map((vouch) => ({
      _id: vouch._id,
      status: vouch.status,
      subjectType: vouch.subjectType,
      subject: vouch.subject,
      relationship: vouch.relationship,
      recommendation: vouch.recommendation,
      isHidden: vouch.isHidden,
      createdAt: vouch.createdAt,
      respondedAt: vouch.respondedAt,
      referrer: vouch.referrer
        ? {
            ...referrerView(vouch.referrer),
            company: vouch.companyName || vouch.referrer.company?.name || "",
            verified: isVerified(vouch.referrer),
          }
        : null,
    })),
  });
});

// POST /api/vouches  { referrerId, projectId } or { referrerId, skill }
const requestVouch = handle(async (request, response) => {
  const { referrerId, projectId, skill } = request.body || {};
  if (!isObjectId(referrerId) || !(await User.exists({ ...VERIFIED, _id: referrerId }))) {
    return fail(response, 400, "Choose a verified referrer.");
  }

  let subject;
  if (projectId) {
    const project =
      isObjectId(projectId) &&
      (await Project.findOne({ _id: projectId, user: request.user._id, isPublished: true, isHidden: false }));
    if (!project) return fail(response, 400, "Choose a project that is published on your showcase.");
    subject = { subjectType: "project", project: project._id, subject: project.title };
  } else {
    const name = typeof skill === "string" ? skill.trim().replace(/\s+/g, " ") : "";
    if (!name) return fail(response, 400, "Choose a project or enter a skill.");
    if (name.length > LIMITS.skillMax) {
      return fail(response, 400, `A skill can be at most ${LIMITS.skillMax} characters.`);
    }
    subject = { subjectType: "skill", subject: name };
  }

  const same = await Vouch.find({
    seeker: request.user._id,
    referrer: referrerId,
    subjectType: subject.subjectType,
    status: { $in: ["pending", "accepted"] },
  });
  const repeated = same.find((vouch) =>
    subject.project
      ? String(vouch.project) === String(subject.project)
      : vouch.subject.toLowerCase() === subject.subject.toLowerCase(),
  );
  if (repeated) {
    return fail(
      response,
      409,
      repeated.status === "pending"
        ? "You are already waiting for this referrer to answer about that."
        : "This referrer has already vouched for that.",
    );
  }

  if (((await givenThisMonth([referrerId])).get(referrerId) || 0) >= LIMITS.maxPerMonth) {
    return fail(response, 409, "This referrer has given all their vouches for this month.");
  }

  // Take the first free slot. The unique index stops two requests using the same one.
  await Vouch.init();
  for (let slot = 0; slot < LIMITS.maxPending; slot += 1) {
    try {
      const vouch = await Vouch.create({
        ...subject,
        seeker: request.user._id,
        referrer: referrerId,
        pendingSlot: slot,
        pendingSubject: subject.project
          ? `project:${subject.project}`
          : `skill:${subject.subject.toLowerCase()}`,
      });
      return response.status(201).json({ status: "ok", vouch });
    } catch (error) {
      if (error.code !== 11000) throw error;
      if (error.keyPattern?.pendingSubject) {
        return fail(response, 409, "You are already waiting for this referrer to answer about that.");
      }
    }
  }
  return fail(response, 409, `You can have at most ${LIMITS.maxPending} vouch requests waiting at a time.`);
});

// PATCH /api/vouches/:id/visibility  { isHidden }
const setVisibility = handle(async (request, response) => {
  if (typeof request.body?.isHidden !== "boolean") {
    return fail(response, 400, "Send isHidden as true or false.");
  }
  const vouch = await Vouch.findOneAndUpdate(
    { _id: request.params.id, seeker: request.user._id, status: "accepted" },
    { isHidden: request.body.isHidden },
    { returnDocument: "after" },
  );
  if (!vouch) return fail(response, 404, "Vouch not found.");
  response.json({ status: "ok", vouch });
});

// DELETE /api/vouches/:id  - withdraw a waiting request, or clear a declined one.
const cancel = handle(async (request, response) => {
  const vouch = await Vouch.findOneAndDelete({
    _id: request.params.id,
    seeker: request.user._id,
    status: { $in: ["pending", "declined"] },
  });
  if (!vouch) return fail(response, 404, "Request not found.");
  response.json({ status: "ok" });
});

// ---------- verified referrer ----------

// GET /api/vouches/inbox
const inbox = handle(async (request, response) => {
  const vouches = await Vouch.find({ referrer: request.user._id })
    .sort({ createdAt: -1 })
    .populate("seeker", PERSON)
    .populate("project", "title problem built technologies role liveUrl codeUrl isPublished isHidden");
  const given = (await givenThisMonth([request.user._id])).get(String(request.user._id)) || 0;

  response.json({
    status: "ok",
    limits: LIMITS,
    givenThisMonth: given,
    vouches: vouches
      .filter((vouch) => vouch.seeker && vouch.seeker.accountStatus === "active")
      .map((vouch) => {
        const project = vouch.project;
        return {
          _id: vouch._id,
          status: vouch.status,
          subjectType: vouch.subjectType,
          subject: vouch.subject,
          relationship: vouch.relationship,
          recommendation: vouch.recommendation,
          createdAt: vouch.createdAt,
          respondedAt: vouch.respondedAt,
          seeker: {
            fullName: vouch.seeker.fullName,
            username: vouch.seeker.username,
            headline: vouch.seeker.headline || "",
          },
          // Only what the seeker is showing publicly right now.
          project:
            project && project.isPublished && !project.isHidden
              ? {
                  problem: project.problem,
                  built: project.built,
                  technologies: project.technologies,
                  role: project.role,
                  liveUrl: project.liveUrl,
                  codeUrl: project.codeUrl,
                }
              : null,
        };
      }),
  });
});

// POST /api/vouches/inbox/:id/accept  { relationship, recommendation }
const accept = handle(async (request, response) => {
  const { relationship } = request.body || {};
  const text = typeof request.body?.recommendation === "string" ? request.body.recommendation.trim() : "";
  if (!RELATIONSHIPS.includes(relationship)) return fail(response, 400, "Say how you know this person.");
  if (!text) return fail(response, 400, "Write a short recommendation.");
  if (text.length > LIMITS.recommendationMax) {
    return fail(response, 400, `Keep the recommendation to ${LIMITS.recommendationMax} characters.`);
  }

  const filter = { _id: request.params.id, referrer: request.user._id, status: "pending" };
  if (!(await Vouch.exists(filter))) return fail(response, 404, "This request is no longer waiting.");

  // Reserve one of this month's vouches first; the filter and unique index cap it at 10.
  await VouchQuota.init();
  const month = dhakaMonth();
  const quota = { referrer: request.user._id, month };
  await VouchQuota.updateOne(quota, { $setOnInsert: { count: 0 } }, { upsert: true }).catch((error) => {
    if (error.code !== 11000) throw error;
  });
  const reserved = await VouchQuota.updateOne(
    { ...quota, count: { $lt: LIMITS.maxPerMonth } },
    { $inc: { count: 1 } },
  );
  if (!reserved.modifiedCount) {
    return fail(response, 409, `You have already given ${LIMITS.maxPerMonth} vouches this month.`);
  }

  const me = await User.findById(request.user._id).select("company").populate("company", "name");
  const vouch = await Vouch.findOneAndUpdate(
    filter,
    {
      $set: {
        status: "accepted",
        relationship,
        recommendation: text,
        companyName: me.company?.name || "",
        respondedAt: new Date(),
      },
      $unset: { pendingSlot: 1, pendingSubject: 1 },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!vouch) {
    await VouchQuota.updateOne(quota, { $inc: { count: -1 } });
    return fail(response, 404, "This request is no longer waiting.");
  }
  response.json({ status: "ok", vouch });
});

// POST /api/vouches/inbox/:id/decline
const decline = handle(async (request, response) => {
  const vouch = await Vouch.findOneAndUpdate(
    { _id: request.params.id, referrer: request.user._id, status: "pending" },
    { $set: { status: "declined", respondedAt: new Date() }, $unset: { pendingSlot: 1, pendingSubject: 1 } },
    { returnDocument: "after" },
  );
  if (!vouch) return fail(response, 404, "This request is no longer waiting.");
  response.json({ status: "ok", vouch });
});

// ---------- public showcase ----------

// Accepted, not hidden, and the referrer is still a verified employee.
async function publicVouches(seekerId) {
  const vouches = await Vouch.find({ seeker: seekerId, status: "accepted", isHidden: false })
    .sort({ respondedAt: -1 })
    .populate(populateReferrer);
  return vouches
    .filter((vouch) => isVerified(vouch.referrer))
    .map((vouch) => ({
      _id: vouch._id,
      subjectType: vouch.subjectType,
      subject: vouch.subject,
      relationship: vouch.relationship,
      recommendation: vouch.recommendation,
      respondedAt: vouch.respondedAt,
      referrerName: vouch.referrer.fullName,
      company: vouch.companyName,
    }));
}

module.exports = {
  searchReferrers,
  listMine,
  requestVouch,
  setVisibility,
  cancel,
  inbox,
  accept,
  decline,
  publicVouches,
};
