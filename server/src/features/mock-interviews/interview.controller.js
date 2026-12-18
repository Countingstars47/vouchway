const User = require("../../models/User");
const Problem = require("../coding/models/Problem");
const CodeSubmission = require("../code-runner/models/CodeSubmission");
const ReferralRequest = require("../referrals/models/ReferralRequest");
const { ACCEPTED_STATUSES } = require("../referrals/constants");
const { sendEmail } = require("../referrals/email");
const { escapeRegex } = require("../../utils/commonInput");
const MockInterview = require("./models/MockInterview");
const { DURATIONS, LIMITS, MARKS, MARK_FIELDS } = require("./constants");
const { DAY, MINUTE, formatWhen, isOpen, opensAt, scorecardDeadline, settle } = require("./lifecycle");

const OBJECT_ID = /^[\da-f]{24}$/i;
const idOf = (value) => (value?._id ?? value)?.toString();
const fail = (response, status, message, extra = {}) => response.status(status).json({ message, ...extra });

function serverError(response, action, error) {
  console.error(`Mock interviews: ${action} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code: error?.code,
  });
  return fail(response, 500, "Something went wrong. Please try again.");
}

const REFERRER_FIELDS = "fullName username jobTitle team company";
const SEEKER_FIELDS = "fullName username headline";
const appUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");

// "referrer" or "seeker": the viewer's side of this interview, or null if it isn't theirs.
function roleIn(interview, user) {
  if (idOf(interview.referrer) === user._id) return "referrer";
  if (idOf(interview.seeker) === user._id) return "seeker";
  return null;
}

function person(user, fields) {
  if (!user?._id) return null;
  const out = { _id: idOf(user), fullName: user.fullName, username: user.username };
  if (fields === "referrer") {
    out.jobTitle = user.jobTitle || "";
    out.company = user.company?.name || "";
    out.companyId = idOf(user.company) || null;
  } else {
    out.headline = user.headline || "";
  }
  return out;
}

// What one side sees. The seeker only learns the problem's difficulty until the room opens.
function formatInterview(interview, role, { withRoom = false } = {}) {
  const now = new Date();
  const problem = interview.problem || {};
  const problemShown =
    role === "referrer" ||
    ["completed", "missed"].includes(interview.status) ||
    (interview.status === "accepted" && now >= opensAt(interview));
  const deadline = scorecardDeadline(interview);
  const out = {
    _id: idOf(interview),
    myRole: role,
    status: interview.status,
    startsAt: interview.startsAt,
    endsAt: interview.endsAt,
    opensAt: opensAt(interview),
    durationMinutes: interview.durationMinutes,
    canJoin: isOpen(interview, now),
    callLink: interview.callLink || "",
    referrer: person(interview.referrer, "referrer"),
    seeker: person(interview.seeker, "seeker"),
    problem: problemShown
      ? { _id: idOf(problem), title: problem.title, slug: problem.slug, difficulty: problem.difficulty }
      : { difficulty: problem.difficulty },
    referralRequest: idOf(interview.referralRequest) || null,
    answeredAt: interview.answeredAt || null,
    declineMessage: interview.declineMessage || "",
    cancelledAt: interview.cancelledAt || null,
    cancelledBy: interview.cancelledBy || null,
    cancelMessage: interview.cancelMessage || "",
    joined: { referrer: Boolean(interview.joined?.referrer), seeker: Boolean(interview.joined?.seeker) },
    endedAt: interview.endedAt || null,
    endedEarly: Boolean(interview.endedEarly),
    scorecard: interview.scorecard?.submittedAt ? formatScorecard(interview.scorecard) : null,
    // For the referrer: a completed interview without a scorecard, still within 7 days.
    scorecardDue: role === "referrer" && !interview.scorecard && deadline && now < deadline ? deadline : null,
    scorecardClosed: Boolean(deadline && !interview.scorecard && now >= deadline),
    createdAt: interview.createdAt,
  };
  // After the interview: the final code and the chat, for both people.
  if (withRoom && ["completed", "missed"].includes(interview.status)) {
    out.room = {
      language: interview.room?.language || "cpp",
      code: interview.room?.code || "",
      runsUsed: interview.room?.runsUsed || 0,
    };
    out.chat = (interview.chat || []).map((message) => ({ from: message.from, text: message.text, at: message.at }));
  }
  return out;
}

function formatScorecard(scorecard) {
  return {
    ...Object.fromEntries(MARK_FIELDS.map((field) => [field, scorecard[field]])),
    labels: Object.fromEntries(MARK_FIELDS.map((field) => [field, MARKS[scorecard[field]]])),
    average: scorecard.average,
    note: scorecard.note,
    wouldRefer: scorecard.wouldRefer,
    submittedAt: scorecard.submittedAt,
  };
}

const POPULATE = [
  ["referrer", REFERRER_FIELDS, { path: "company", select: "name" }],
  ["seeker", SEEKER_FIELDS],
  ["problem", "title slug difficulty"],
];
function populated(query) {
  for (const [path, select, nested] of POPULATE) {
    query.populate(nested ? { path, select, populate: nested } : { path, select });
  }
  return query;
}

async function loadMine(user, id) {
  if (!OBJECT_ID.test(id || "")) return null;
  const interview = await populated(
    MockInterview.findOne({ _id: id, $or: [{ referrer: user._id }, { seeker: user._id }] }),
  ).lean();
  return interview;
}

async function email(userId, subject, lines) {
  const user = await User.findById(userId).select("email fullName").lean();
  if (!user?.email) return;
  await sendEmail({ to: user.email, subject, text: [`Hi ${user.fullName},`, "", ...lines].join("\n") });
}

// ---------- Setting one up (verified referrers) ----------

// GET /api/mock-interviews/seekers?q=   job seekers by name or username
async function searchSeekers(request, response) {
  const q = typeof request.query.q === "string" ? request.query.q.trim() : "";
  if (q.length < LIMITS.searchMin || q.length > LIMITS.searchMax) {
    return fail(response, 400, `Type ${LIMITS.searchMin} to ${LIMITS.searchMax} characters of a name or username.`);
  }
  try {
    const pattern = new RegExp(escapeRegex(q), "i");
    const seekers = await User.find({
      role: "job_seeker",
      accountStatus: "active",
      $or: [{ fullName: pattern }, { username: pattern }],
    })
      .select(SEEKER_FIELDS)
      .sort({ fullName: 1 })
      .limit(10)
      .lean();
    return response.status(200).json({ seekers: seekers.map((seeker) => person(seeker, "seeker")) });
  } catch (error) {
    return serverError(response, "seeker search", error);
  }
}

// GET /api/mock-interviews/seekers/:id   one job seeker (when invited from a referral request)
async function getSeeker(request, response) {
  if (!OBJECT_ID.test(request.params.id || "")) return fail(response, 404, "Job seeker not found.");
  try {
    const seeker = await User.findOne({ _id: request.params.id, role: "job_seeker", accountStatus: "active" })
      .select(SEEKER_FIELDS)
      .lean();
    if (!seeker) return fail(response, 404, "Job seeker not found.");
    return response.status(200).json({ seeker: person(seeker, "seeker") });
  } catch (error) {
    return serverError(response, "seeker", error);
  }
}

// GET /api/mock-interviews/problems?search=&seeker=   problems to choose from, marking the
// ones this seeker has already solved (an interviewer wants a problem they haven't seen).
async function listProblems(request, response) {
  const search = typeof request.query.search === "string" ? request.query.search.trim() : "";
  if (search.length > 100) return fail(response, 400, "Search must be 100 characters or fewer.");
  const seeker = OBJECT_ID.test(request.query.seeker || "") ? request.query.seeker : null;
  try {
    const filter = { deletedAt: null };
    if (search) filter.title = new RegExp(escapeRegex(search), "i");
    const [problems, solved] = await Promise.all([
      Problem.find(filter)
        .select("title slug difficulty difficultyRank topics company author")
        .populate("company", "name")
        .sort({ difficultyRank: 1, title: 1 })
        .limit(30)
        .lean(),
      seeker ? CodeSubmission.distinct("problem", { user: seeker, verdict: "accepted" }) : [],
    ]);
    const solvedSet = new Set(solved.map(String));
    return response.status(200).json({
      problems: problems.map((problem) => ({
        _id: idOf(problem),
        title: problem.title,
        slug: problem.slug,
        difficulty: problem.difficulty,
        topics: problem.topics,
        company: problem.company?.name || "",
        mine: idOf(problem.author) === request.user._id,
        solvedBySeeker: solvedSet.has(idOf(problem)),
      })),
    });
  } catch (error) {
    return serverError(response, "problem list", error);
  }
}

function readSchedule(body = {}) {
  const startsAt = new Date(body.startsAt);
  if (typeof body.startsAt !== "string" || Number.isNaN(startsAt.getTime())) return { error: "Choose a date and start time." };
  const now = Date.now();
  if (startsAt.getTime() < now + LIMITS.startMinMinutes * MINUTE) {
    return { error: `Choose a start time at least ${LIMITS.startMinMinutes} minutes from now.` };
  }
  if (startsAt.getTime() > now + LIMITS.startMaxDays * DAY) return { error: `Choose a date within the next ${LIMITS.startMaxDays} days.` };
  const durationMinutes = Number(body.durationMinutes);
  if (!DURATIONS.includes(durationMinutes)) return { error: "Length must be 30, 45 or 60 minutes." };
  let callLink = "";
  if (body.callLink !== undefined && body.callLink !== null && body.callLink !== "") {
    if (typeof body.callLink !== "string") return { error: "The call link must be text." };
    callLink = body.callLink.trim();
    let url;
    try {
      url = new URL(callLink);
    } catch {
      url = null;
    }
    if (!url || url.protocol !== "https:" || callLink.length > LIMITS.callLinkMax) {
      return { error: "The call link must be a full https:// link, e.g. a Google Meet or Zoom link." };
    }
  }
  return { value: { startsAt, durationMinutes, endsAt: new Date(startsAt.getTime() + durationMinutes * MINUTE), callLink } };
}

// Another interview (waiting for an answer or accepted) at an overlapping time.
async function clash(userId, field, startsAt, endsAt) {
  return MockInterview.findOne({
    [field]: userId,
    status: { $in: ["invited", "accepted"] },
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
  })
    .select("_id")
    .lean();
}

// POST /api/mock-interviews  { seeker, problem, startsAt, durationMinutes, callLink?, referralRequest? }
async function createInterview(request, response) {
  const body = request.body || {};
  if (!OBJECT_ID.test(body.seeker || "")) return fail(response, 400, "Choose the job seeker to invite.");
  if (!OBJECT_ID.test(body.problem || "")) return fail(response, 400, "Choose a problem from the Problem Bank.");
  const schedule = readSchedule(body);
  if (schedule.error) return fail(response, 400, schedule.error);
  const { startsAt, endsAt, durationMinutes, callLink } = schedule.value;
  try {
    await settle({ referrer: request.user._id });
    await settle({ seeker: body.seeker });
    const [seeker, problem] = await Promise.all([
      User.findOne({ _id: body.seeker, role: "job_seeker", accountStatus: "active" }).select("fullName").lean(),
      Problem.findOne({ _id: body.problem, deletedAt: null }).select("title difficulty").lean(),
    ]);
    if (!seeker) return fail(response, 400, "That job seeker can't be invited.");
    if (!problem) return fail(response, 400, "That problem isn't in the Problem Bank any more.");

    let referralRequest;
    if (body.referralRequest !== undefined && body.referralRequest !== null) {
      if (!OBJECT_ID.test(body.referralRequest)) return fail(response, 400, "Unknown referral request.");
      const linked = await ReferralRequest.findOne({
        _id: body.referralRequest,
        referrer: request.user._id,
        seeker: body.seeker,
        status: { $in: ACCEPTED_STATUSES },
      })
        .select("_id")
        .lean();
      if (!linked) return fail(response, 400, "You can invite from a referral request only after accepting it.");
      referralRequest = linked._id;
    }

    if (await clash(request.user._id, "referrer", startsAt, endsAt)) {
      return fail(response, 409, "You already have a mock interview at that time. Choose another time.");
    }
    if (await clash(body.seeker, "seeker", startsAt, endsAt)) {
      return fail(response, 409, `${seeker.fullName} already has a mock interview at that time. Choose another time.`);
    }

    const interview = await MockInterview.create({
      referrer: request.user._id,
      seeker: body.seeker,
      problem: problem._id,
      ...(referralRequest ? { referralRequest } : {}),
      startsAt,
      endsAt,
      durationMinutes,
      ...(callLink ? { callLink } : {}),
    });
    email(body.seeker, `Mock interview invitation from ${request.user.fullName}`, [
      `${request.user.fullName} invited you to a ${durationMinutes}-minute mock coding interview on ${formatWhen(startsAt)} (Bangladesh time).`,
      `The problem is ${problem.difficulty}; you'll see it when the room opens, 5 minutes before the start.`,
      "",
      `Accept or decline it here: ${appUrl()}/mock-interviews/${interview._id}`,
    ]).catch(() => {});
    const saved = await loadMine(request.user, idOf(interview));
    return response.status(201).json({ message: "Invitation sent.", interview: formatInterview(saved, "referrer") });
  } catch (error) {
    return serverError(response, "create", error);
  }
}

// ---------- Lists and one interview (both sides) ----------

// GET /api/mock-interviews   your interviews, newest first (both roles)
async function listInterviews(request, response) {
  try {
    const field = request.user.role === "referrer" ? "referrer" : "seeker";
    await settle({ [field]: request.user._id });
    const interviews = await populated(
      MockInterview.find({ [field]: request.user._id }).select("-chat -room.code").sort({ startsAt: -1 }).limit(200),
    ).lean();
    return response.status(200).json({
      now: new Date(),
      interviews: interviews.map((interview) => formatInterview(interview, field)),
    });
  } catch (error) {
    return serverError(response, "list", error);
  }
}

// GET /api/mock-interviews/:id
async function getInterview(request, response) {
  try {
    let interview = await loadMine(request.user, request.params.id);
    if (!interview) return fail(response, 404, "Mock interview not found.");
    await settle({ _id: interview._id });
    interview = await loadMine(request.user, request.params.id);
    return response.status(200).json({
      now: new Date(),
      interview: formatInterview(interview, roleIn(interview, request.user), { withRoom: true }),
    });
  } catch (error) {
    return serverError(response, "get", error);
  }
}

function readMessage(body = {}) {
  const raw = body.message;
  if (raw !== undefined && raw !== null && typeof raw !== "string") return { error: "The message must be text." };
  const message = String(raw ?? "").trim();
  if (message.length > LIMITS.messageMax) return { error: `Keep the message to ${LIMITS.messageMax} characters.` };
  return { value: message };
}

// Changes the status of one interview if it is still in `from` and hasn't started.
// The status check is part of the update, so two clicks (or two people) can't both win.
async function change(request, response, { as, from, set, done, mail }) {
  try {
    const before = await loadMine(request.user, request.params.id);
    if (!before) return fail(response, 404, "Mock interview not found.");
    await settle({ _id: before._id });
    const role = roleIn(before, request.user);
    if (as && role !== as) return fail(response, 403, as === "seeker" ? "Only the invited job seeker can do this." : "Only the interviewer can do this.");
    const result = await MockInterview.updateOne(
      { _id: before._id, status: { $in: from }, startsAt: { $gt: new Date() } },
      { $set: set(role) },
    );
    const interview = await loadMine(request.user, request.params.id);
    if (result.modifiedCount !== 1) {
      return fail(response, 409, whyNot(interview), { interview: formatInterview(interview, role) });
    }
    mail(interview, role).catch(() => {});
    return response.status(200).json({ message: done, interview: formatInterview(interview, role) });
  } catch (error) {
    return serverError(response, "change", error);
  }
}

function whyNot(interview) {
  const text = {
    accepted: "You've already accepted this interview.",
    declined: "This invitation was declined.",
    cancelled: "This interview was cancelled.",
    expired: "This invitation expired: it wasn't accepted before the start time.",
    completed: "This interview is over.",
    missed: "This interview is over.",
  };
  if (interview.status === "accepted") return "This interview has already started.";
  return text[interview.status] || "This can't be changed any more.";
}

// POST /api/mock-interviews/:id/accept   (the seeker, before the start)
function acceptInterview(request, response) {
  return change(request, response, {
    as: "seeker",
    from: ["invited"],
    set: () => ({ status: "accepted", answeredAt: new Date() }),
    done: "Accepted. You can join 5 minutes before the start.",
    mail: (interview) =>
      email(idOf(interview.referrer), `${interview.seeker.fullName} accepted your mock interview`, [
        `${interview.seeker.fullName} accepted the mock interview on ${formatWhen(interview.startsAt)} (Bangladesh time).`,
        `Room: ${appUrl()}/mock-interviews/${interview._id}`,
      ]),
  });
}

// POST /api/mock-interviews/:id/decline  { message? }   (the seeker)
function declineInterview(request, response) {
  const input = readMessage(request.body);
  if (input.error) return fail(response, 400, input.error);
  return change(request, response, {
    as: "seeker",
    from: ["invited"],
    set: () => ({ status: "declined", answeredAt: new Date(), ...(input.value ? { declineMessage: input.value } : {}) }),
    done: "Declined.",
    mail: (interview) =>
      email(idOf(interview.referrer), `${interview.seeker.fullName} declined your mock interview`, [
        `${interview.seeker.fullName} declined the mock interview on ${formatWhen(interview.startsAt)}.`,
        input.value ? `Their message: ${input.value}` : null,
      ].filter(Boolean)),
  });
}

// POST /api/mock-interviews/:id/cancel  { message? }   (either person, before the start)
function cancelInterview(request, response) {
  const input = readMessage(request.body);
  if (input.error) return fail(response, 400, input.error);
  return change(request, response, {
    from: ["invited", "accepted"],
    set: (role) => ({ status: "cancelled", cancelledAt: new Date(), cancelledBy: role, ...(input.value ? { cancelMessage: input.value } : {}) }),
    done: "Cancelled.",
    mail: (interview, role) => {
      const by = role === "referrer" ? interview.referrer.fullName : interview.seeker.fullName;
      const other = role === "referrer" ? idOf(interview.seeker) : idOf(interview.referrer);
      return email(other, `Mock interview on ${formatWhen(interview.startsAt)} cancelled`, [
        `${by} cancelled the mock interview on ${formatWhen(interview.startsAt)} (Bangladesh time).`,
        input.value ? `Their message: ${input.value}` : null,
      ].filter(Boolean));
    },
  });
}

// ---------- Scorecard (the referrer, within 7 days) ----------

function readScorecard(body = {}) {
  const marks = {};
  for (const field of MARK_FIELDS) {
    const value = body[field];
    if (!Number.isInteger(value) || value < 1 || value > 5) return { error: "Give every mark from 1 to 5." };
    marks[field] = value;
  }
  if (typeof body.note !== "string") return { error: "Write a short note on what to improve." };
  const note = body.note.replace(/\r\n?/g, "\n").trim();
  if (note.length < LIMITS.noteMin) return { error: `Write a short note on what to improve (at least ${LIMITS.noteMin} characters).` };
  if (note.length > LIMITS.noteMax) return { error: `Keep the note to ${LIMITS.noteMax} characters.` };
  if (typeof body.wouldRefer !== "boolean") return { error: 'Answer "Would you refer this person?"' };
  const average = Math.round(((marks.problemSolving + marks.codeQuality + marks.communication) / 3) * 10) / 10;
  return { value: { ...marks, average, note, wouldRefer: body.wouldRefer } };
}

// POST /api/mock-interviews/:id/scorecard  { problemSolving, codeQuality, communication, note, wouldRefer }
async function submitScorecard(request, response) {
  const input = readScorecard(request.body);
  if (input.error) return fail(response, 400, input.error);
  try {
    const before = await loadMine(request.user, request.params.id);
    if (!before) return fail(response, 404, "Mock interview not found.");
    if (roleIn(before, request.user) !== "referrer") return fail(response, 403, "Only the interviewer fills in the scorecard.");
    await settle({ _id: before._id });
    const now = new Date();
    const result = await MockInterview.updateOne(
      {
        _id: before._id,
        status: "completed",
        scorecard: { $exists: false },
        endedAt: { $gt: new Date(now.getTime() - LIMITS.scorecardDays * DAY) },
      },
      { $set: { scorecard: { ...input.value, submittedAt: now } } },
    );
    const interview = await loadMine(request.user, request.params.id);
    if (result.modifiedCount !== 1) {
      let message = "The scorecard can be filled in only after a completed interview.";
      if (interview.scorecard) message = "You've already sent the scorecard for this interview.";
      else if (interview.status === "missed") message = "No scorecard: one of you didn't join this interview.";
      else if (interview.status === "completed") message = `The scorecard had to be sent within ${LIMITS.scorecardDays} days after the interview.`;
      return fail(response, 409, message);
    }
    email(idOf(interview.seeker), `Your mock interview scorecard from ${interview.referrer.fullName}`, [
      `${interview.referrer.fullName} sent the scorecard for your mock interview on ${formatWhen(interview.startsAt)}.`,
      ...MARK_FIELDS.map((field) => `${LABEL[field]}: ${input.value[field]} / 5 (${MARKS[input.value[field]]})`),
      `What to improve: ${input.value.note}`,
      `Would they refer you? ${input.value.wouldRefer ? "Yes" : "Not yet"}`,
      "",
      `See it here: ${appUrl()}/mock-interviews/${interview._id}`,
    ]).catch(() => {});
    return response.status(200).json({ message: "Scorecard sent.", interview: formatInterview(interview, "referrer", { withRoom: true }) });
  } catch (error) {
    return serverError(response, "scorecard", error);
  }
}

const LABEL = { problemSolving: "Problem solving", codeQuality: "Code quality", communication: "Communication" };

module.exports = {
  acceptInterview,
  cancelInterview,
  createInterview,
  declineInterview,
  formatInterview,
  getInterview,
  getSeeker,
  listInterviews,
  listProblems,
  readSchedule,
  readScorecard,
  roleIn,
  searchSeekers,
  submitScorecard,
};
