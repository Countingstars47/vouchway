const User = require("../../models/User");
const ReferralRequest = require("./models/ReferralRequest");
const {
  ACCEPTED_STATUSES,
  LIMITS,
  NOT_REFERRED_REASONS,
  REFERRAL_METHODS,
  RESULTS,
  RESULT_STAGE,
} = require("./constants");
const { sendEmail } = require("./email");
const { expireOverdue } = require("./lifecycle");
const { OBJECT_ID, REFERRER_FIELDS, fail, findOwnRequest, formatRequest, serverError } = require("./referral.controller");
const { INBOX_STATUSES, findInboxRequest } = require("./inbox.controller");

// Module 3 (Member 4):
//   Referral Decision & Feedback   the referrer records what happened after accepting.
//   Application Tracker            the seeker's requests on a timeline, their results and rates.
//   Referral Stats                 the referrer's own numbers.

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

function cleanText(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

// ---------- Referral Decision & Feedback (referrer) ----------

// Returns { value } or { error } from { outcome, method, referralId, reason, note }.
function readDecision(body = {}) {
  const { outcome, method, reason } = body;
  for (const key of ["referralId", "note"]) {
    const raw = body[key];
    if (raw !== undefined && raw !== null && typeof raw !== "string") return { error: "Notes and IDs must be text." };
  }
  const note = cleanText(body.note);
  if (note.length > LIMITS.decisionNoteMax) return { error: `Keep the note to ${LIMITS.decisionNoteMax} characters.` };

  if (outcome === "referred") {
    if (!Object.hasOwn(REFERRAL_METHODS, method || "")) return { error: "Choose how you referred them." };
    const referralId = cleanText(body.referralId).replace(/\s+/g, " ");
    if (referralId.length > LIMITS.referralIdMax) return { error: `Keep the referral ID to ${LIMITS.referralIdMax} characters.` };
    return { value: { outcome, method, ...(referralId ? { referralId } : {}), ...(note ? { note } : {}) } };
  }
  if (outcome === "not_referred") {
    if (!Object.hasOwn(NOT_REFERRED_REASONS, reason || "")) return { error: "Choose why you didn't refer them." };
    if (reason === "other" && note.length < LIMITS.otherReasonMin) {
      return { error: `With "Other", write the reason (at least ${LIMITS.otherReasonMin} characters).` };
    }
    return { value: { outcome, reason, ...(note ? { note } : {}) } };
  }
  return { error: 'Choose "Referred" or "Not referred".' };
}

// POST /api/referrals/inbox/:id/decision
// Only an accepted request, only once. The status check is part of the update.
async function recordDecision(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  const input = readDecision(request.body);
  if (input.error) return fail(response, 400, input.error);
  try {
    const decision = { ...input.value, decidedAt: new Date() };
    const result = await ReferralRequest.updateOne(
      { _id: request.params.id, referrer: request.user._id, status: "accepted" },
      { $set: { status: decision.outcome, decision } },
    );
    if (result.matchedCount === 0) {
      const existing = await ReferralRequest.findOne({
        _id: request.params.id,
        referrer: request.user._id,
        status: { $in: INBOX_STATUSES },
      })
        .select("status")
        .lean();
      if (!existing) return fail(response, 404, "Request not found.");
      return fail(
        response,
        409,
        existing.status === "referred" || existing.status === "not_referred"
          ? "You already recorded what happened with this request."
          : "You can record what happened only after accepting a request.",
      );
    }
    const updated = await findInboxRequest(request.user._id, request.params.id);
    notifySeekerOfDecision(updated, request.user.fullName).catch(() => {});
    return response.status(200).json({
      message: decision.outcome === "referred" ? "Marked as referred." : "Marked as not referred.",
      request: formatRequest(updated),
    });
  } catch (error) {
    return serverError(response, "decision", error);
  }
}

// The seeker hears about the decision and the feedback by email (logged when Gmail isn't set up).
async function notifySeekerOfDecision(referral, referrerName) {
  const seeker = await User.findById(referral.seeker._id).select("email fullName").lean();
  if (!seeker?.email) return;
  const { decision } = referral;
  const referred = decision.outcome === "referred";
  const appUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  await sendEmail({
    to: seeker.email,
    subject: referred
      ? `${referrerName} referred you for ${referral.jobTitle}`
      : `Feedback on your referral request for ${referral.jobTitle}`,
    text: [
      `Hi ${seeker.fullName},`,
      "",
      referred
        ? `${referrerName} (${referral.company?.name}) referred you for ${referral.jobTitle}.`
        : `${referrerName} (${referral.company?.name}) didn't refer you for ${referral.jobTitle} this time.`,
      referred ? `How: ${REFERRAL_METHODS[decision.method]}` : `Reason: ${NOT_REFERRED_REASONS[decision.reason]}`,
      referred && decision.referralId ? `Referral ID: ${decision.referralId}` : null,
      decision.note ? `Their feedback: ${decision.note}` : null,
      "",
      referred
        ? "When you hear back (interview, offer, hired or not selected), update it on VouchWay."
        : "Use the feedback for your next request.",
      `See it on VouchWay: ${appUrl}/referrals/${referral._id}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });
}

// ---------- Application Tracker (job seeker) ----------

// POST /api/referrals/:id/result  { result: interviewing | offer | hired | not_selected }
// Only after being referred. Each change is kept with its date.
async function updateResult(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  const { result } = request.body || {};
  if (!Object.hasOwn(RESULTS, result || "")) {
    return fail(response, 400, "Choose Interviewing, Offer, Hired or Not selected.");
  }
  try {
    const changed = await ReferralRequest.updateOne(
      { _id: request.params.id, seeker: request.user._id, status: "referred", result: { $ne: result } },
      { $set: { result }, $push: { resultHistory: { result, at: new Date() } } },
    );
    if (changed.matchedCount === 0) {
      const existing = await ReferralRequest.findOne({ _id: request.params.id, seeker: request.user._id })
        .select("status result")
        .lean();
      if (!existing) return fail(response, 404, "Request not found.");
      if (existing.status !== "referred") return fail(response, 409, "You can update the result only after being referred.");
      return fail(response, 409, `Your latest update is already "${RESULTS[result]}".`);
    }
    const updated = await findOwnRequest(request.user._id, request.params.id);
    return response.status(200).json({ message: "Result updated.", request: formatRequest(updated) });
  } catch (error) {
    return serverError(response, "result update", error);
  }
}

// Every change of a request, oldest first: [{ status, at }].
function timelineOf(request) {
  const events = [{ status: "draft", at: request.createdAt }];
  if (request.sentAt) events.push({ status: "sent", at: request.sentAt });
  if (request.answeredAt) {
    events.push({ status: ACCEPTED_STATUSES.includes(request.status) ? "accepted" : "declined", at: request.answeredAt });
  }
  if (request.expiredAt) events.push({ status: "expired", at: request.expiredAt });
  if (request.decision?.decidedAt) events.push({ status: request.decision.outcome, at: request.decision.decidedAt });
  for (const entry of request.resultHistory || []) events.push({ status: entry.result, at: entry.at });
  return events;
}

// Counts and rates from a list of requests (statuses + results).
function summarize(requests) {
  const count = (names) => requests.filter((item) => names.includes(item.status)).length;
  const accepted = count(ACCEPTED_STATUSES);
  const declined = count(["declined"]);
  const expired = count(["expired"]);
  const referred = count(["referred"]);
  const stage = (item) => Math.max(0, ...(item.resultHistory || []).map((entry) => RESULT_STAGE[entry.result]));
  const referredItems = requests.filter((item) => item.status === "referred");
  return {
    drafts: count(["draft"]),
    sent: requests.filter((item) => item.status !== "draft").length,
    waiting: count(["sent"]),
    accepted,
    declined,
    expired,
    toDecide: count(["accepted"]),
    referred,
    notReferred: count(["not_referred"]),
    // accepted ÷ (accepted + declined + expired); referred ÷ accepted. null when there is nothing to divide by.
    acceptanceRate: percent(accepted, accepted + declined + expired),
    referralRate: percent(referred, accepted),
    // "ever reached": an offer means there was an interview, a hire means an offer.
    interviews: referredItems.filter((item) => stage(item) >= 1).length,
    offers: referredItems.filter((item) => stage(item) >= 2).length,
    hires: referredItems.filter((item) => stage(item) >= 3).length,
    notSelected: referredItems.filter((item) => item.result === "not_selected").length,
  };
}

// GET /api/referrals/tracker: all your requests with their timeline, and your summary.
async function getTracker(request, response) {
  try {
    await expireOverdue({ seeker: request.user._id });
    const requests = await ReferralRequest.find({ seeker: request.user._id })
      .populate("company", "name")
      .populate("referrer", REFERRER_FIELDS)
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();
    const summary = summarize(requests);
    return response.status(200).json({
      summary,
      requests: requests.map((item) => ({ ...formatRequest(item), timeline: timelineOf(item) })),
    });
  } catch (error) {
    return serverError(response, "tracker", error);
  }
}

// ---------- Referral Stats (referrer) ----------

// GET /api/referrals/inbox/stats
async function getReferrerStats(request, response) {
  try {
    const mine = { referrer: request.user._id };
    await expireOverdue(mine);
    const requests = await ReferralRequest.find({ ...mine, status: { $in: INBOX_STATUSES } })
      .select("status decision result resultHistory")
      .lean();
    const summary = summarize(requests);
    const byMethod = Object.fromEntries(Object.keys(REFERRAL_METHODS).map((key) => [key, 0]));
    for (const item of requests) if (item.status === "referred" && item.decision?.method) byMethod[item.decision.method] += 1;
    return response.status(200).json({
      stats: {
        received: requests.length,
        waiting: summary.waiting,
        accepted: summary.accepted,
        declined: summary.declined,
        expired: summary.expired,
        toDecide: summary.toDecide,
        referralsMade: summary.referred,
        notReferred: summary.notReferred,
        interviews: summary.interviews,
        offers: summary.offers,
        hires: summary.hires,
        notSelected: summary.notSelected,
        acceptanceRate: summary.acceptanceRate,
        referralRate: summary.referralRate,
        byMethod: Object.entries(byMethod).map(([method, count]) => ({ method, label: REFERRAL_METHODS[method], count })),
      },
    });
  } catch (error) {
    return serverError(response, "referrer stats", error);
  }
}

module.exports = { getReferrerStats, getTracker, readDecision, recordDecision, summarize, timelineOf, updateResult };
