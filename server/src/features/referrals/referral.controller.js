const Company = require("../../models/Company");
const User = require("../../models/User");
const ReferralRequest = require("./models/ReferralRequest");
const ReferralResume = require("./models/ReferralResume");
const { ACCEPTED_STATUSES, DECLINE_REASONS, LIMITS, NOT_REFERRED_REASONS, REFERRAL_METHODS, RESULTS } = require("./constants");
const { sendEmail } = require("./email");
const { expireOverdue, expiresAt, monthlyStatus, releaseMonthlySlot, reserveMonthlySlot } = require("./lifecycle");
const { cloudinaryConfigured, uploadToCloudinary } = require("./storage");
const { missingForSend, todayInDhaka, validateFields } = require("./validation");

const OBJECT_ID = /^[\da-f]{24}$/i;
// email and phone are only ever sent to the browser once a request is accepted (see formatRequest).
const REFERRER_FIELDS = "fullName jobTitle team verificationStatus accountStatus email phone";
// Once accepted, both people see each other's email and phone (if added), also after the decision.
const CONTACT_STATUSES = new Set(ACCEPTED_STATUSES);
const EDITABLE = [
  "company",
  "referrer",
  "resume",
  "jobTitle",
  "jobDescription",
  "jobLink",
  "projectLink",
  "earliestStartDate",
  "whyThisJob",
  "achievement",
];

const fail = (response, status, message, extra = {}) => response.status(status).json({ message, ...extra });
const idOf = (value) => (value?._id ?? value)?.toString();

function serverError(response, action, error) {
  console.error(`Referral requests: ${action} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code: error?.code,
  });
  return fail(response, 500, "Something went wrong. Please try again.");
}

// Referrers a seeker can ask: approved, not suspended.
const verifiedReferrerFilter = { role: "referrer", verificationStatus: "approved", accountStatus: "active" };

function formatResume(resume) {
  if (!resume || !resume._id) return null;
  return {
    _id: idOf(resume),
    originalName: resume.originalName,
    bytes: resume.bytes,
    storage: resume.storage,
    url: resume.storage === "cloudinary" ? resume.url : null,
    previewUrl: resume.previewUrl || null,
    createdAt: resume.createdAt,
  };
}

// Module 3: the referrer's decision after accepting, with readable labels.
function formatDecision(decision) {
  if (!decision?.outcome) return null;
  const referred = decision.outcome === "referred";
  return {
    outcome: decision.outcome,
    method: referred ? decision.method || null : null,
    methodLabel: referred && decision.method ? REFERRAL_METHODS[decision.method] : null,
    referralId: referred ? decision.referralId || "" : "",
    reason: referred ? null : decision.reason || null,
    reasonLabel: !referred && decision.reason ? NOT_REFERRED_REASONS[decision.reason] : null,
    note: decision.note || "",
    decidedAt: decision.decidedAt,
  };
}

const contactOf = (person, shared) =>
  shared ? { contact: { email: person.email || "", phone: person.phone || "" } } : {};

function formatRequest(request) {
  const shared = CONTACT_STATUSES.has(request.status);
  return {
    _id: idOf(request),
    status: request.status,
    // only filled in for the referrer's inbox (the seeker already knows who they are)
    seeker: request.seeker?._id
      ? {
          _id: idOf(request.seeker),
          fullName: request.seeker.fullName,
          username: request.seeker.username,
          headline: request.seeker.headline || "",
          city: request.seeker.city || "",
          ...contactOf(request.seeker, shared),
        }
      : undefined,
    company: request.company?._id ? { _id: idOf(request.company), name: request.company.name } : null,
    referrer: request.referrer?._id
      ? {
          _id: idOf(request.referrer),
          fullName: request.referrer.fullName,
          jobTitle: request.referrer.jobTitle || "",
          team: request.referrer.team || "",
          verified: request.referrer.verificationStatus === "approved",
          ...contactOf(request.referrer, shared),
        }
      : null,
    jobTitle: request.jobTitle || "",
    jobDescription: request.jobDescription || "",
    jobLink: request.jobLink || "",
    resume: formatResume(request.resume),
    projectLink: request.projectLink || "",
    earliestStartDate: request.earliestStartDate || "",
    whyThisJob: request.whyThisJob || "",
    achievement: request.achievement || "",
    missing: request.status === "draft" ? missingForSend(request) : [],
    sentAt: request.sentAt || null,
    emailStatus: request.emailStatus || null,
    expiresAt: request.status === "sent" ? expiresAt(request.sentAt) : null,
    answeredAt: request.answeredAt || null,
    declineReason: request.declineReason || null,
    declineReasonLabel: request.declineReason ? DECLINE_REASONS[request.declineReason] : null,
    responseMessage: request.responseMessage || "",
    expiredAt: request.expiredAt || null,
    decision: formatDecision(request.decision),
    result: request.result || null,
    resultLabel: request.result ? RESULTS[request.result] : null,
    resultHistory: (request.resultHistory || []).map((entry) => ({ result: entry.result, label: RESULTS[entry.result], at: entry.at })),
    copiedFrom: request.copiedFrom ? idOf(request.copiedFrom) : null,
    resentFrom: request.resentFrom ? idOf(request.resentFrom) : null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

function findOwnRequest(seekerId, id) {
  return ReferralRequest.findOne({ _id: id, seeker: seekerId })
    .populate("company", "name")
    .populate("referrer", REFERRER_FIELDS)
    .populate("resume", "originalName bytes storage url previewUrl createdAt")
    .lean();
}

// How many of the seeker's requests are waiting for an answer, and at which companies.
async function waitingSummary(seekerId) {
  await expireOverdue({ seeker: seekerId }); // an expired request no longer counts as waiting
  const waiting = await ReferralRequest.find({ seeker: seekerId, status: "sent" }).select("company").lean();
  const perCompany = new Map();
  for (const request of waiting) {
    const key = idOf(request.company);
    perCompany.set(key, (perCompany.get(key) || 0) + 1);
  }
  return {
    waiting: waiting.length,
    maxWaiting: LIMITS.maxWaiting,
    // companies where the per-company limit is reached
    fullCompanies: [...perCompany].filter(([, count]) => count >= LIMITS.maxWaitingPerCompany).map(([key]) => key),
  };
}

// ---------- picking a company and a referrer ----------

// GET /api/referrals/companies
async function listCompanies(request, response) {
  try {
    const [companies, referrers, summary] = await Promise.all([
      Company.find({ isActive: true }).select("name").lean(),
      User.find(verifiedReferrerFilter).select("company").lean(),
      waitingSummary(request.user._id),
    ]);
    // Referrers who reached their monthly limit don't count until next month.
    const month = await monthlyStatus(referrers.map((referrer) => referrer._id));
    const counts = new Map();
    const busy = new Map();
    for (const referrer of referrers) {
      const key = idOf(referrer.company);
      if (!key) continue;
      const target = month[idOf(referrer)]?.full ? busy : counts;
      target.set(key, (target.get(key) || 0) + 1);
    }
    const fullHere = new Set(summary.fullCompanies);
    const list = companies
      .map((company) => ({
        _id: idOf(company),
        name: company.name,
        referrerCount: counts.get(idOf(company)) || 0,
        busyReferrerCount: busy.get(idOf(company)) || 0,
        hasWaitingRequest: fullHere.has(idOf(company)),
      }))
      .sort((a, b) => (b.referrerCount > 0) - (a.referrerCount > 0) || a.name.localeCompare(b.name));
    return response.status(200).json({ companies: list, limits: summary });
  } catch (error) {
    return serverError(response, "company list", error);
  }
}

// GET /api/referrals/companies/:id/referrers
async function listReferrers(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 400, "Invalid company id.");
  try {
    const company = await Company.findOne({ _id: request.params.id, isActive: true }).select("name").lean();
    if (!company) return fail(response, 404, "Company not found.");
    const all = await User.find({ ...verifiedReferrerFilter, company: company._id })
      .select("fullName jobTitle team")
      .sort({ fullName: 1 })
      .lean();
    // Referrers who reached their monthly limit are hidden until next month.
    const month = await monthlyStatus(all.map((referrer) => referrer._id));
    const referrers = all.filter((referrer) => !month[idOf(referrer)]?.full);
    return response.status(200).json({
      company: { _id: idOf(company), name: company.name },
      busyReferrerCount: all.length - referrers.length,
      // Only ids, so a saved draft can say why its referrer isn't listed.
      busyReferrerIds: all.filter((referrer) => month[idOf(referrer)]?.full).map(idOf),
      referrers: referrers.map((referrer) => ({
        _id: idOf(referrer),
        fullName: referrer.fullName,
        jobTitle: referrer.jobTitle || "",
        team: referrer.team || "",
        verified: true,
      })),
    });
  } catch (error) {
    return serverError(response, "referrer list", error);
  }
}

// ---------- resume upload ----------

// POST /api/referrals/resumes  (body: the PDF itself, Content-Type: application/pdf)
async function uploadResume(request, response) {
  const file = request.body;
  if (!Buffer.isBuffer(file) || file.length === 0) {
    return fail(response, 400, "Send the resume as a PDF file.");
  }
  if (file.length > LIMITS.resumeBytes) return fail(response, 413, "Resume must be 2 MB or smaller.");
  if (file.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return fail(response, 400, "That file is not a PDF.");
  }

  let originalName = "resume.pdf";
  try {
    originalName = decodeURIComponent(String(request.get("X-File-Name") || "resume.pdf"));
  } catch {
    // keep the default name
  }
  originalName = originalName.replace(/[^\w\s.()-]/g, "").trim().slice(0, 150) || "resume.pdf";
  if (!/\.pdf$/i.test(originalName)) originalName += ".pdf";

  try {
    let stored = { storage: "database", data: file };
    if (cloudinaryConfigured()) stored = await uploadToCloudinary(file);

    const resume = await ReferralResume.create({
      user: request.user._id,
      originalName,
      bytes: file.length,
      ...stored,
    });
    return response.status(201).json({ message: "Resume uploaded.", resume: formatResume(resume) });
  } catch (error) {
    if (error.code === "CLOUDINARY_FAILED") {
      return fail(response, 502, `Could not store the resume on Cloudinary: ${error.message}`);
    }
    return serverError(response, "resume upload", error);
  }
}

// GET /api/referrals/resumes (the seeker's recent uploads, to reuse one)
async function listResumes(request, response) {
  try {
    const resumes = await ReferralResume.find({ user: request.user._id })
      .select("originalName bytes storage url previewUrl createdAt")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return response.status(200).json({ resumes: resumes.map(formatResume) });
  } catch (error) {
    return serverError(response, "resume list", error);
  }
}

// Sends a resume PDF: a redirect for Cloudinary files, the bytes for database files.
async function sendResumeFile(response, resumeId) {
  const resume = await ReferralResume.findById(resumeId).select("+data originalName storage url"); // not lean: Mongoose gives the PDF back as a Buffer
  if (!resume) return fail(response, 404, "Resume not found.");
  if (resume.storage === "cloudinary") return response.redirect(resume.url);

  const data = Buffer.from(resume.data);
  response.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${resume.originalName.replace(/[^\w\s.()-]/g, "")}"`,
    "Content-Length": String(data.length),
    "Cache-Control": "private, no-store",
  });
  return response.status(200).send(data);
}

// GET /api/referrals/resumes/:id/file (the seeker's own resume)
async function downloadResume(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Resume not found.");
  try {
    const owned = await ReferralResume.exists({ _id: request.params.id, user: request.user._id });
    if (!owned) return fail(response, 404, "Resume not found.");
    return await sendResumeFile(response, request.params.id);
  } catch (error) {
    return serverError(response, "resume download", error);
  }
}

// ---------- requests ----------

// Checks that the chosen company, referrer and resume make sense for this seeker.
async function checkReferences(seekerId, request) {
  if (request.referrer && !request.company) return "Choose the company first.";
  if (request.company) {
    const company = await Company.exists({ _id: request.company, isActive: true });
    if (!company) return "That company is not available.";
  }
  if (request.referrer) {
    const referrer = await User.exists({ ...verifiedReferrerFilter, _id: request.referrer, company: request.company });
    if (!referrer) return "That referrer is not a verified referrer at this company.";
  }
  if (request.resume) {
    const resume = await ReferralResume.exists({ _id: request.resume, user: seekerId });
    if (!resume) return "Upload your resume again.";
  }
  return "";
}

// GET /api/referrals?status=draft|sent|answered  (answered = anything after sent: accepted, declined, expired, referred, not referred)
async function listRequests(request, response) {
  const { status } = request.query;
  if (status !== undefined && !["draft", "sent", "answered"].includes(status)) {
    return fail(response, 400, "Status must be draft, sent or answered.");
  }
  try {
    await expireOverdue({ seeker: request.user._id });
    const filter = { seeker: request.user._id };
    if (status === "answered") filter.status = { $in: [...ACCEPTED_STATUSES, "declined", "expired"] };
    else if (status) filter.status = status;
    const [requests, summary, drafts] = await Promise.all([
      ReferralRequest.find(filter)
        .populate("company", "name")
        .populate("referrer", REFERRER_FIELDS)
        .populate("resume", "originalName bytes storage url previewUrl createdAt")
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      waitingSummary(request.user._id),
      ReferralRequest.countDocuments({ seeker: request.user._id, status: "draft" }),
    ]);
    return response.status(200).json({
      requests: requests.map(formatRequest),
      limits: { ...summary, drafts },
    });
  } catch (error) {
    return serverError(response, "list", error);
  }
}

// GET /api/referrals/:id
async function getRequest(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  try {
    await expireOverdue({ seeker: request.user._id });
    const found = await findOwnRequest(request.user._id, request.params.id);
    if (!found) return fail(response, 404, "Request not found.");
    return response.status(200).json({ request: formatRequest(found) });
  } catch (error) {
    return serverError(response, "detail", error);
  }
}

// POST /api/referrals  (creates a draft; any fields may be left empty)
async function createDraft(request, response) {
  const validation = validateFields(request.body ?? {});
  if (validation.error) return fail(response, 400, validation.error);
  try {
    const problem = await checkReferences(request.user._id, validation.value);
    if (problem) return fail(response, 400, problem);
    const draft = await ReferralRequest.create({ ...validation.value, seeker: request.user._id, status: "draft" });
    return response.status(201).json({
      message: "Draft saved.",
      request: formatRequest(await findOwnRequest(request.user._id, draft._id)),
    });
  } catch (error) {
    if (error?.name === "ValidationError") return fail(response, 400, "Request data is invalid.");
    return serverError(response, "create", error);
  }
}

async function loadOwnDraft(request, response) {
  if (!OBJECT_ID.test(request.params.id)) {
    fail(response, 404, "Request not found.");
    return null;
  }
  const draft = await ReferralRequest.findOne({ _id: request.params.id, seeker: request.user._id });
  if (!draft) {
    fail(response, 404, "Request not found.");
    return null;
  }
  if (draft.status !== "draft") {
    fail(response, 409, "This request was already sent, so it can no longer be changed. Copy it to make a new one.");
    return null;
  }
  return draft;
}

// PUT /api/referrals/:id  (drafts only; send only the fields that changed)
async function updateDraft(request, response) {
  const validation = validateFields(request.body);
  if (validation.error) return fail(response, 400, validation.error);
  try {
    const draft = await loadOwnDraft(request, response);
    if (!draft) return undefined;

    const next = {};
    for (const key of EDITABLE) next[key] = draft[key] ? draft[key].toString() : undefined;
    Object.assign(next, validation.value);
    // Changing the company clears a referrer from the old company.
    if ("company" in validation.value && !("referrer" in validation.value) && next.company !== idOf(draft.company)) {
      next.referrer = undefined;
    }
    const problem = await checkReferences(request.user._id, next);
    if (problem) return fail(response, 400, problem);

    for (const key of EDITABLE) draft.set(key, next[key]);
    await draft.save();
    return response.status(200).json({
      message: "Draft saved.",
      request: formatRequest(await findOwnRequest(request.user._id, draft._id)),
    });
  } catch (error) {
    if (error?.name === "ValidationError") return fail(response, 400, "Request data is invalid.");
    return serverError(response, "update", error);
  }
}

// Sends a complete draft (shared by Send and Resend). Checks everything, takes a place in the
// referrer's month, emails them. Returns { status, body } for the response.
async function sendDraft(draft, seeker) {
  const missing = missingForSend(draft);
  if (missing.length) return { status: 400, body: { message: `Before sending, add ${missing.join(", ")}.`, missing } };
  if (draft.earliestStartDate < todayInDhaka()) {
    return { status: 400, body: { message: "Your earliest start date is in the past. Pick today or a later date." } };
  }
  const problem = await checkReferences(seeker._id, draft);
  if (problem) return { status: 400, body: { message: problem } };

  const summary = await waitingSummary(seeker._id);
  if (summary.waiting >= LIMITS.maxWaiting) {
    return {
      status: 409,
      body: { message: `You already have ${LIMITS.maxWaiting} requests waiting for an answer. You can send more once one is answered.` },
    };
  }
  const waitingHere = { status: 409, body: { message: "You already have a request waiting at this company. Wait for an answer first." } };
  if (summary.fullCompanies.includes(idOf(draft.company))) return waitingHere;

  // The referrer's monthly limit: one database operation checks and counts it.
  const month = await reserveMonthlySlot(draft.referrer);
  if (!month) {
    return {
      status: 409,
      body: { message: "This referrer isn't taking more requests this month. Choose another referrer.", referrerFull: true },
    };
  }
  draft.status = "sent";
  draft.sentAt = new Date();
  try {
    await draft.save();
  } catch (error) {
    await releaseMonthlySlot(draft.referrer, month);
    if (error?.code === 11000) return waitingHere;
    throw error;
  }

  const [referrer, company] = await Promise.all([
    User.findById(draft.referrer).select("email fullName").lean(),
    Company.findById(draft.company).select("name").lean(),
  ]);
  const appUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  draft.emailStatus = await sendEmail({
    to: referrer.email,
    subject: `New referral request: ${draft.jobTitle} at ${company.name}`,
    text: [
      `Hi ${referrer.fullName},`,
      "",
      `${seeker.fullName} asked you for a referral on VouchWay.`,
      "",
      `Job: ${draft.jobTitle} at ${company.name}`,
      draft.jobLink ? `Job link: ${draft.jobLink}` : null,
      `Can start from: ${draft.earliestStartDate}`,
      `Project: ${draft.projectLink}`,
      "",
      "Why this job?",
      draft.whyThisJob,
      "",
      "One achievement that fits this job:",
      draft.achievement,
      "",
      `Please answer within 7 days. See the full request and resume in your referral inbox: ${appUrl}/referrals/inbox`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });
  await draft.save();
  return { status: 200, body: { message: "Request sent.", request: formatRequest(await findOwnRequest(seeker._id, draft._id)) } };
}

// POST /api/referrals/:id/send
async function sendRequest(request, response) {
  try {
    const draft = await loadOwnDraft(request, response);
    if (!draft) return undefined;
    const result = await sendDraft(draft, request.user);
    return response.status(result.status).json(result.body);
  } catch (error) {
    return serverError(response, "send", error);
  }
}

// ---------- sending again after a decline or expiry ----------

// The referrers this request (and the requests it was resent from) already went to.
async function askedReferrers(original) {
  const asked = new Set();
  let current = original;
  for (let hops = 0; current && hops < 20; hops += 1) {
    if (current.referrer) asked.add(idOf(current.referrer));
    current = current.resentFrom
      ? await ReferralRequest.findById(current.resentFrom).select("referrer resentFrom").lean()
      : null;
  }
  // Requests resent from this one count too.
  const later = await ReferralRequest.find({ resentFrom: original._id }).select("referrer").lean();
  for (const item of later) if (item.referrer) asked.add(idOf(item.referrer));
  return asked;
}

async function loadResendable(request, response) {
  if (!OBJECT_ID.test(request.params.id)) {
    fail(response, 404, "Request not found.");
    return null;
  }
  await expireOverdue({ seeker: request.user._id });
  const original = await ReferralRequest.findOne({ _id: request.params.id, seeker: request.user._id }).lean();
  if (!original) {
    fail(response, 404, "Request not found.");
    return null;
  }
  if (original.status !== "declined" && original.status !== "expired") {
    fail(response, 409, "Only a declined or expired request can be sent to another referrer.");
    return null;
  }
  return original;
}

// GET /api/referrals/:id/resend-options  (other referrers at the same company who can still be asked)
async function resendOptions(request, response) {
  try {
    const original = await loadResendable(request, response);
    if (!original) return undefined;
    const asked = await askedReferrers(original);
    const all = await User.find({ ...verifiedReferrerFilter, company: original.company })
      .select("fullName jobTitle team")
      .sort({ fullName: 1 })
      .lean();
    const month = await monthlyStatus(all.map((referrer) => referrer._id));
    const referrers = all.filter((referrer) => !asked.has(idOf(referrer)) && !month[idOf(referrer)]?.full);
    return response.status(200).json({
      referrers: referrers.map((referrer) => ({
        _id: idOf(referrer),
        fullName: referrer.fullName,
        jobTitle: referrer.jobTitle || "",
        team: referrer.team || "",
        verified: true,
      })),
      alreadyAsked: asked.size,
    });
  } catch (error) {
    return serverError(response, "resend options", error);
  }
}

// POST /api/referrals/:id/resend  { referrer }
// Sends the same request to another referrer at the same company, as a new request.
async function resendRequest(request, response) {
  const referrerId = request.body?.referrer;
  if (typeof referrerId !== "string" || !OBJECT_ID.test(referrerId)) return fail(response, 400, "Choose a referrer.");
  try {
    const original = await loadResendable(request, response);
    if (!original) return undefined;
    if ((await askedReferrers(original)).has(referrerId)) {
      return fail(response, 400, "This request already went to that referrer. Choose another one.");
    }
    const fields = {};
    for (const key of EDITABLE) if (original[key] !== undefined) fields[key] = original[key];
    const draft = await ReferralRequest.create({
      ...fields,
      referrer: referrerId,
      seeker: request.user._id,
      status: "draft",
      resentFrom: original._id,
    });
    let result;
    try {
      result = await sendDraft(draft, request.user);
    } catch (error) {
      await draft.deleteOne();
      throw error;
    }
    if (result.status !== 200) {
      await draft.deleteOne(); // nothing half-made is left behind
      if (/start date is in the past/.test(result.body.message)) {
        result.body.message += " Copy the request to make a new draft with a new date.";
      }
    }
    return response.status(result.status === 200 ? 201 : result.status).json(result.body);
  } catch (error) {
    return serverError(response, "resend", error);
  }
}

// POST /api/referrals/:id/copy  (any of the seeker's requests -> a new draft)
async function copyRequest(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Request not found.");
  try {
    const original = await ReferralRequest.findOne({ _id: request.params.id, seeker: request.user._id }).lean();
    if (!original) return fail(response, 404, "Request not found.");

    const fields = {};
    for (const key of EDITABLE) if (original[key] !== undefined) fields[key] = original[key];
    // Keep the referrer only if they can still be asked.
    if (fields.referrer && (await checkReferences(request.user._id, { company: fields.company, referrer: fields.referrer }))) {
      delete fields.referrer;
    }
    const copy = await ReferralRequest.create({
      ...fields,
      seeker: request.user._id,
      status: "draft",
      copiedFrom: original._id,
    });
    return response.status(201).json({
      message: "Copied to a new draft.",
      request: formatRequest(await findOwnRequest(request.user._id, copy._id)),
    });
  } catch (error) {
    return serverError(response, "copy", error);
  }
}

// DELETE /api/referrals/:id  (drafts only)
async function deleteDraft(request, response) {
  try {
    const draft = await loadOwnDraft(request, response);
    if (!draft) return undefined;
    await draft.deleteOne();
    return response.status(200).json({ message: "Draft deleted." });
  } catch (error) {
    return serverError(response, "delete", error);
  }
}

module.exports = {
  // shared with the referrer inbox
  CONTACT_STATUSES,
  OBJECT_ID,
  REFERRER_FIELDS,
  fail,
  findOwnRequest,
  formatRequest,
  sendResumeFile,
  serverError,
  // job seeker endpoints
  copyRequest,
  createDraft,
  deleteDraft,
  downloadResume,
  getRequest,
  listCompanies,
  listReferrers,
  listRequests,
  listResumes,
  resendOptions,
  resendRequest,
  sendRequest,
  updateDraft,
  uploadResume,
};
