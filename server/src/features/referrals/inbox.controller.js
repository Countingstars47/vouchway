const User = require("../../models/User");
const ReferralRequest = require("./models/ReferralRequest");
const ReferrerSettings = require("./models/ReferrerSettings");
const { ACCEPTED_STATUSES, DECLINE_REASONS, LIMITS, MONTHLY_LIMIT } = require("./constants");
const { sendEmail } = require("./email");
const { expireOverdue, monthInDhaka, monthlyStatus } = require("./lifecycle");
const {
  OBJECT_ID,
  REFERRER_FIELDS,
  fail,
  formatRequest,
  sendResumeFile,
  serverError,
} = require("./referral.controller");

// Referrer Inbox: verified referrers see the requests sent to them and answer them.
// Drafts are never visible here; only requests the seeker actually sent.

// email and phone are only included in the reply once a request is accepted (formatRequest).
const SEEKER_FIELDS = "fullName username headline city email phone";
const INBOX_STATUSES = ["sent", ...ACCEPTED_STATUSES, "declined", "expired"];
// The inbox's filters. "accepted" includes the ones already marked Referred or Not referred.
const INBOX_FILTERS = {
  sent: ["sent"],
  accepted: ACCEPTED_STATUSES,
  declined: ["declined"],
  expired: ["expired"],
  all: INBOX_STATUSES,
};
const RESUME_FIELDS = "originalName bytes storage url previewUrl createdAt";
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function findInboxRequest(referrerId, id) {
  return ReferralRequest.findOne({ _id: id, referrer: referrerId, status: { $in: INBOX_STATUSES } })
    .populate("seeker", SEEKER_FIELDS)
    .populate("company", "name")
    .populate("referrer", REFERRER_FIELDS)
    .populate("resume", RESUME_FIELDS)
    .lean();
}

async function monthFor(referrerId) {
  const status = (await monthlyStatus([referrerId]))[String(referrerId)];
  return { month: monthInDhaka(), ...status };
}

// GET /api/referrals/inbox?status=sent|accepted|declined|expired|all&q=<job title>
// Newest first. `counts` are per filter (+ `toDecide`: accepted, outcome not recorded yet);
// `month` is this month's limit and how many arrived.
async function listInbox(request, response) {
  const { status = "sent" } = request.query;
  const q = typeof request.query.q === "string" ? request.query.q.trim().slice(0, LIMITS.searchMax) : "";
  if (!Object.hasOwn(INBOX_FILTERS, status)) {
    return fail(response, 400, "Status must be sent, accepted, declined, expired or all.");
  }
  try {
    const mine = { referrer: request.user._id };
    await expireOverdue(mine);
    const filter = { ...mine, status: { $in: INBOX_FILTERS[status] } };
    if (q) filter.jobTitle = { $regex: escapeRegex(q), $options: "i" };
    const [requests, counts, month] = await Promise.all([
      ReferralRequest.find(filter)
        .populate("seeker", SEEKER_FIELDS)
        .populate("company", "name")
        .populate("resume", RESUME_FIELDS)
        .sort({ sentAt: -1 })
        .limit(100)
        .lean(),
      Promise.all(INBOX_STATUSES.map((name) => ReferralRequest.countDocuments({ ...mine, status: name }))),
      monthFor(request.user._id),
    ]);
    const byStatus = Object.fromEntries(INBOX_STATUSES.map((name, index) => [name, counts[index]]));
    const total = (names) => names.reduce((sum, name) => sum + byStatus[name], 0);
    return response.status(200).json({
      requests: requests.map(formatRequest),
      counts: {
        ...Object.fromEntries(Object.entries(INBOX_FILTERS).map(([name, names]) => [name, total(names)])),
        toDecide: byStatus.accepted,
      },
      month,
    });
  } catch (error) {
    return serverError(response, "inbox list", error);
  }
}

// GET /api/referrals/inbox/settings
async function getSettings(request, response) {
  try {
    return response.status(200).json({ ...(await monthFor(request.user._id)), range: MONTHLY_LIMIT });
  } catch (error) {
    return serverError(response, "settings", error);
  }
}

// PUT /api/referrals/inbox/settings  { monthlyLimit }
async function updateSettings(request, response) {
  const value = request.body?.monthlyLimit;
  if (!Number.isInteger(value) || value < MONTHLY_LIMIT.min || value > MONTHLY_LIMIT.max) {
    return fail(response, 400, `The monthly limit must be a whole number from ${MONTHLY_LIMIT.min} to ${MONTHLY_LIMIT.max}.`);
  }
  try {
    await ReferrerSettings.updateOne(
      { user: request.user._id },
      { $set: { monthlyLimit: value } },
      { upsert: true },
    );
    return response.status(200).json({ message: "Monthly limit saved.", ...(await monthFor(request.user._id)), range: MONTHLY_LIMIT });
  } catch (error) {
    return serverError(response, "settings update", error);
  }
}

// GET /api/referrals/inbox/:id
async function getInboxRequest(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  try {
    await expireOverdue({ referrer: request.user._id });
    const found = await findInboxRequest(request.user._id, request.params.id);
    if (!found) return fail(response, 404, "Request not found.");
    return response.status(200).json({ request: formatRequest(found) });
  } catch (error) {
    return serverError(response, "inbox detail", error);
  }
}

// GET /api/referrals/inbox/:id/resume (the resume attached to a request sent to you)
async function getInboxResume(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Resume not found.");
  try {
    const found = await ReferralRequest.findOne({
      _id: request.params.id,
      referrer: request.user._id,
      status: { $in: INBOX_STATUSES },
    })
      .select("resume")
      .lean();
    if (!found?.resume) return fail(response, 404, "Resume not found.");
    return await sendResumeFile(response, found.resume);
  } catch (error) {
    return serverError(response, "inbox resume", error);
  }
}

// { reason, message } for a decline, { message } for an accept. Returns { value } or { error }.
function readAnswer(body, decision) {
  const raw = body?.message;
  if (raw !== undefined && raw !== null && typeof raw !== "string") return { error: "The note must be text." };
  const message = String(raw ?? "").replace(/\r\n?/g, "\n").trim();
  if (message.length > LIMITS.responseMax) return { error: `Keep the note to ${LIMITS.responseMax} characters.` };
  if (decision === "accepted") return { value: { message } };

  const reason = body?.reason;
  if (!Object.hasOwn(DECLINE_REASONS, reason || "")) return { error: "Choose a reason for declining." };
  if (reason === "other" && message.length < LIMITS.otherReasonMin) {
    return { error: `With "Other", write the reason (at least ${LIMITS.otherReasonMin} characters).` };
  }
  return { value: { reason, message } };
}

// Accept or decline. Only a waiting request can be answered, and only once.
function answer(decision) {
  return async function answerRequest(request, response) {
    if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
    const input = readAnswer(request.body, decision);
    if (input.error) return fail(response, 400, input.error);
    try {
      await expireOverdue({ referrer: request.user._id });
      const set = { status: decision, answeredAt: new Date() };
      if (input.value.message) set.responseMessage = input.value.message;
      if (decision === "declined") set.declineReason = input.value.reason;
      // The status check is part of the update, so two clicks (or two tabs) can't answer twice.
      const result = await ReferralRequest.updateOne(
        { _id: request.params.id, referrer: request.user._id, status: "sent" },
        { $set: set },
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
          existing.status === "expired"
            ? "This request expired: it wasn't answered within 7 days."
            : "This request has already been answered.",
        );
      }

      const updated = await findInboxRequest(request.user._id, request.params.id);
      notifySeeker(updated, request.user.fullName).catch(() => {});
      return response.status(200).json({
        message: decision === "accepted" ? "Request accepted." : "Request declined.",
        request: formatRequest(updated),
      });
    } catch (error) {
      return serverError(response, decision === "accepted" ? "accept" : "decline", error);
    }
  };
}

// Tells the seeker about the answer (logged instead when Gmail isn't set up).
async function notifySeeker(referral, referrerName) {
  const seeker = await User.findById(referral.seeker._id).select("email fullName").lean();
  if (!seeker?.email) return;
  const accepted = referral.status === "accepted";
  const appUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  await sendEmail({
    to: seeker.email,
    subject: `${referrerName} ${accepted ? "accepted" : "declined"} your referral request for ${referral.jobTitle}`,
    text: [
      `Hi ${seeker.fullName},`,
      "",
      `${referrerName} (${referral.company?.name}) ${accepted ? "accepted" : "declined"} your referral request for ${referral.jobTitle}.`,
      !accepted && referral.declineReason ? `Reason: ${DECLINE_REASONS[referral.declineReason]}` : null,
      referral.responseMessage ? `${accepted ? "Their note" : "Note"}: ${referral.responseMessage}` : null,
      accepted ? "You can now see each other's contact details on the request." : "You can send the same request to another referrer at this company.",
      "",
      `See it on VouchWay: ${appUrl}/referrals/${referral._id}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });
}

module.exports = {
  INBOX_STATUSES,
  SEEKER_FIELDS,
  acceptRequest: answer("accepted"),
  declineRequest: answer("declined"),
  findInboxRequest,
  getInboxRequest,
  getInboxResume,
  getSettings,
  listInbox,
  updateSettings,
};
