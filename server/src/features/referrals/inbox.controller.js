const User = require("../../models/User");
const ReferralRequest = require("./models/ReferralRequest");
const { LIMITS } = require("./constants");
const { sendEmail } = require("./email");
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

const SEEKER_FIELDS = "fullName username headline city";
const INBOX_STATUSES = ["sent", "accepted", "declined"];

function findInboxRequest(referrerId, id) {
  return ReferralRequest.findOne({ _id: id, referrer: referrerId, status: { $in: INBOX_STATUSES } })
    .populate("seeker", SEEKER_FIELDS)
    .populate("company", "name")
    .populate("referrer", REFERRER_FIELDS)
    .populate("resume", "originalName bytes storage url previewUrl createdAt")
    .lean();
}

// GET /api/referrals/inbox?status=sent|accepted|declined
async function listInbox(request, response) {
  const { status = "sent" } = request.query;
  if (!INBOX_STATUSES.includes(status)) return fail(response, 400, "Status must be sent, accepted or declined.");
  try {
    const mine = { referrer: request.user._id };
    const [requests, waiting, accepted, declined] = await Promise.all([
      ReferralRequest.find({ ...mine, status })
        .populate("seeker", SEEKER_FIELDS)
        .populate("company", "name")
        .sort(status === "sent" ? { sentAt: 1 } : { answeredAt: -1 }) // oldest waiting first
        .limit(100)
        .lean(),
      ReferralRequest.countDocuments({ ...mine, status: "sent" }),
      ReferralRequest.countDocuments({ ...mine, status: "accepted" }),
      ReferralRequest.countDocuments({ ...mine, status: "declined" }),
    ]);
    return response.status(200).json({
      requests: requests.map(formatRequest),
      counts: { sent: waiting, accepted, declined },
    });
  } catch (error) {
    return serverError(response, "inbox list", error);
  }
}

// GET /api/referrals/inbox/:id
async function getInboxRequest(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  try {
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

function readMessage(body, required) {
  const raw = body?.message;
  if (raw !== undefined && raw !== null && typeof raw !== "string") return { error: "Message must be text." };
  const message = String(raw ?? "").replace(/\r\n?/g, "\n").trim();
  if (required && message.length < LIMITS.declineReasonMin) {
    return { error: `Give a short reason (at least ${LIMITS.declineReasonMin} characters) so the candidate knows why.` };
  }
  if (message.length > LIMITS.responseMax) return { error: `Keep it to ${LIMITS.responseMax} characters.` };
  return { message };
}

// Accept or decline. Only a waiting request can be answered, and only once.
function answer(decision) {
  return async function answerRequest(request, response) {
    if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
    const input = readMessage(request.body, decision === "declined");
    if (input.error) return fail(response, 400, input.error);
    try {
      // The status check is part of the update, so two clicks (or two tabs) can't answer twice.
      const result = await ReferralRequest.updateOne(
        { _id: request.params.id, referrer: request.user._id, status: "sent" },
        { $set: { status: decision, answeredAt: new Date(), ...(input.message ? { responseMessage: input.message } : {}) } },
      );
      if (result.matchedCount === 0) {
        const exists = await ReferralRequest.exists({
          _id: request.params.id,
          referrer: request.user._id,
          status: { $in: INBOX_STATUSES },
        });
        return exists
          ? fail(response, 409, "This request has already been answered.")
          : fail(response, 404, "Request not found.");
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
      referral.responseMessage ? `\n${accepted ? "Their note" : "Their reason"}: ${referral.responseMessage}` : null,
      "",
      `See it on VouchWay: ${appUrl}/referrals/${referral._id}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });
}

module.exports = {
  acceptRequest: answer("accepted"),
  declineRequest: answer("declined"),
  getInboxRequest,
  getInboxResume,
  listInbox,
};
