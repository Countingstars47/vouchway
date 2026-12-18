const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const User = require("../../models/User");
const getCorsOptions = require("../../config/cors");
const Problem = require("../coding/models/Problem");
const { LANGUAGES, LIMITS: RUNNER } = require("../code-runner/constants");
const { JudgeError, runCode, runTests } = require("../code-runner/judge.service");
const MockInterview = require("./models/MockInterview");
const { LIMITS } = require("./constants");
const { closeInterview, isOpen, opensAt, settle } = require("./lifecycle");

// The live room (Socket.io, namespace /mock-interviews).
//
// The server keeps each open room in memory: the code, the language, who is typing, the chat
// and the runs. Whoever is typing sends the whole code a moment after each change; the server
// passes it to the other person right away and saves it to MongoDB every few seconds, so a
// refresh or a dropped connection comes back to the same code. A timer closes the room at the
// end time. VouchWay runs as one server process, so one in-memory copy per room is enough.

const SAVE_EVERY_MS = 3000;
const OBJECT_ID = /^[\da-f]{24}$/i;
const idOf = (value) => (value?._id ?? value)?.toString();

const rooms = new Map(); // interview id → room
let namespace = null;

// ---------- Sign-in for the live connection (same token as the API) ----------

async function authenticate(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    const secret = process.env.JWT_SECRET;
    if (typeof token !== "string" || typeof secret !== "string") throw new Error("no token");
    const payload = jwt.verify(token, secret);
    if (typeof payload?.sub !== "string" || !OBJECT_ID.test(payload.sub)) throw new Error("bad token");
    const user = await User.findById(payload.sub).select("fullName username role accountStatus verificationStatus").lean();
    if (!user || user.accountStatus !== "active") throw new Error("no user");
    socket.data.user = { _id: idOf(user), fullName: user.fullName, role: user.role, verified: user.verificationStatus === "approved" };
    return next();
  } catch {
    return next(new Error("Please log in again."));
  }
}

// ---------- Room state ----------

async function openRoom(interview) {
  const id = idOf(interview);
  if (rooms.has(id)) return rooms.get(id);
  const problem = await Problem.findById(interview.problem)
    .select("title slug difficulty topics description samples timeLimit")
    .lean();
  const room = {
    id,
    referrer: idOf(interview.referrer),
    seeker: idOf(interview.seeker),
    endsAt: new Date(interview.endsAt),
    callLink: interview.callLink || "",
    language: interview.room?.language || "cpp",
    code: interview.room?.code || "",
    controller: interview.room?.controller || "seeker",
    runsUsed: interview.room?.runsUsed || 0,
    chat: (interview.chat || []).map((message) => ({ from: message.from, text: message.text, at: message.at })),
    problem: problem
      ? {
          title: problem.title,
          slug: problem.slug,
          difficulty: problem.difficulty,
          topics: problem.topics || [],
          description: problem.description,
          samples: problem.samples.map((sample) => ({ input: sample.input || "", output: sample.output, explanation: sample.explanation || "" })),
          timeLimit: problem.timeLimit,
        }
      : null,
    names: {},
    online: { referrer: new Set(), seeker: new Set() },
    lastChat: { referrer: 0, seeker: 0 },
    dirty: false,
    running: false,
    closing: false,
  };
  const people = await User.find({ _id: { $in: [room.referrer, room.seeker] } }).select("fullName").lean();
  for (const person of people) room.names[idOf(person) === room.referrer ? "referrer" : "seeker"] = person.fullName;
  room.saveTimer = setInterval(() => save(room).catch(() => {}), SAVE_EVERY_MS);
  room.endTimer = setTimeout(() => finish(id, { early: false }).catch(() => {}), Math.max(0, room.endsAt - Date.now()));
  rooms.set(id, room);
  return room;
}

async function save(room) {
  if (!room.dirty) return;
  room.dirty = false;
  await MockInterview.updateOne(
    { _id: room.id },
    { $set: { "room.language": room.language, "room.code": room.code, "room.controller": room.controller, "room.savedAt": new Date() } },
  );
}

function forget(room) {
  clearInterval(room.saveTimer);
  clearTimeout(room.endTimer);
  rooms.delete(room.id);
}

const presence = (room) => ({ referrer: room.online.referrer.size > 0, seeker: room.online.seeker.size > 0 });

function snapshot(room, role) {
  return {
    role,
    now: new Date(),
    endsAt: room.endsAt,
    callLink: room.callLink,
    names: room.names,
    problem: room.problem,
    language: room.language,
    code: room.code,
    controller: room.controller,
    runs: { used: room.runsUsed, max: LIMITS.roomRuns },
    running: room.running,
    chat: room.chat,
    presence: presence(room),
  };
}

// Closes the room (time is up, or the referrer ended it): saves the code, marks the interview
// completed (both joined) or missed, tells both people and disconnects them.
async function finish(id, { early }) {
  const room = rooms.get(id);
  if (room) {
    if (room.closing) return;
    room.closing = true;
    room.dirty = true;
    await save(room);
  }
  const status = await closeInterview(id, { endedAt: early ? new Date() : room?.endsAt || new Date(), early });
  if (namespace) {
    namespace.to(id).emit("ended", { status: status || "completed", early });
    namespace.in(id).disconnectSockets(true);
  }
  if (room) forget(room);
}

// ---------- Events ----------

function whyClosed(interview) {
  const now = new Date();
  if (interview.status === "accepted" && now < opensAt(interview)) {
    return { message: "The room opens 5 minutes before the start.", opensAt: opensAt(interview) };
  }
  const text = {
    invited: "Accept the invitation first.",
    declined: "This invitation was declined.",
    cancelled: "This interview was cancelled.",
    expired: "This invitation expired.",
    completed: "This interview is over.",
    missed: "This interview is over.",
  };
  return { message: text[interview.status] || "This interview is over." };
}

function onConnection(socket) {
  const user = socket.data.user;

  socket.on("join", async (input, ack = () => {}) => {
    try {
      const id = typeof input?.interviewId === "string" ? input.interviewId : "";
      if (!OBJECT_ID.test(id)) return ack({ error: "Mock interview not found." });
      const mine = { _id: id, $or: [{ referrer: user._id }, { seeker: user._id }] };
      if (!(await MockInterview.exists(mine))) return ack({ error: "Mock interview not found." });
      await settle({ _id: id });
      const interview = await MockInterview.findOne(mine).lean();
      if (!isOpen(interview)) return ack({ error: whyClosed(interview).message, closed: true, ...whyClosed(interview), status: interview.status });

      const role = idOf(interview.referrer) === user._id ? "referrer" : "seeker";
      if (role === "referrer" && !user.verified) return ack({ error: "Approved referrer access is required." });
      const room = await openRoom(interview);
      if (room.closing) return ack({ error: "This interview is over.", closed: true });
      // First time this person joins: needed for "completed" (both joined) vs "missed".
      if (!interview.joined?.[role]) {
        await MockInterview.updateOne({ _id: id, [`joined.${role}`]: { $exists: false } }, { $set: { [`joined.${role}`]: new Date() } });
      }
      socket.data.room = id;
      socket.data.role = role;
      socket.join(id);
      room.online[role].add(socket.id);
      socket.to(id).emit("presence", presence(room));
      return ack({ ok: true, state: snapshot(room, role) });
    } catch (error) {
      logError("join", error);
      return ack({ error: "Couldn't join the room. Please try again." });
    }
  });

  const current = () => {
    const room = rooms.get(socket.data.room || "");
    return room && !room.closing ? room : null;
  };

  // The person typing sends { language, code } a moment after each change.
  socket.on("edit", (input) => {
    const room = current();
    if (!room || room.controller !== socket.data.role) return;
    if (typeof input?.code !== "string" || Buffer.byteLength(input.code) > RUNNER.codeBytesMax) return;
    if (input.language !== undefined && !Object.hasOwn(LANGUAGES, input.language)) return;
    room.code = input.code;
    if (input.language) room.language = input.language;
    room.dirty = true;
    socket.to(room.id).emit("edit", { language: room.language, code: room.code });
  });

  // Either person can take over the typing with one click.
  socket.on("take-control", () => {
    const room = current();
    if (!room || room.controller === socket.data.role) return;
    room.controller = socket.data.role;
    room.dirty = true;
    namespace.to(room.id).emit("control", { controller: room.controller });
  });

  socket.on("chat", async (input, ack = () => {}) => {
    const room = current();
    if (!room) return ack({ error: "The room is closed." });
    const text = typeof input?.text === "string" ? input.text.trim() : "";
    if (!text) return ack({ error: "Write a message first." });
    if (text.length > LIMITS.chatMax) return ack({ error: `Keep messages to ${LIMITS.chatMax} characters.` });
    const role = socket.data.role;
    if (Date.now() - room.lastChat[role] < 300) return ack({ error: "Slow down a little." });
    room.lastChat[role] = Date.now();
    const message = { from: role, text, at: new Date() };
    room.chat.push(message);
    if (room.chat.length > LIMITS.chatKept) room.chat.splice(0, room.chat.length - LIMITS.chatKept);
    try {
      await MockInterview.updateOne({ _id: room.id }, { $push: { chat: { $each: [message], $slice: -LIMITS.chatKept } } });
    } catch (error) {
      logError("chat", error);
    }
    namespace.to(room.id).emit("chat", message);
    return ack({ ok: true });
  });

  // Run on the sample input, or on custom input. Both people see the output.
  // Uses the room's own allowance (30 per interview), not the seeker's daily runs.
  socket.on("run", async (input, ack = () => {}) => {
    const room = current();
    if (!room) return ack({ error: "The room is closed." });
    if (room.running) return ack({ error: "A run is already going. Wait for it to finish." });
    if (!room.code.trim()) return ack({ error: "Write some code first." });
    const customInput = typeof input?.customInput === "string" ? input.customInput.replace(/\r\n?/g, "\n") : null;
    if (customInput !== null && Buffer.byteLength(customInput) > RUNNER.customInputBytesMax) {
      return ack({ error: "Custom input must be 64 KB or smaller." });
    }
    room.running = true;
    let counted = false;
    try {
      const taken = await MockInterview.updateOne(
        { _id: room.id, status: "accepted", "room.runsUsed": { $lt: LIMITS.roomRuns } },
        { $inc: { "room.runsUsed": 1 } },
      );
      if (taken.modifiedCount !== 1) {
        return ack({ error: `You've used all ${LIMITS.roomRuns} runs for this interview.` });
      }
      counted = true;
      room.runsUsed += 1;
      const { language, code } = room;
      const by = socket.data.role;
      const mode = customInput === null ? "samples" : "custom";
      namespace.to(room.id).emit("run-start", { by, mode, runs: { used: room.runsUsed, max: LIMITS.roomRuns } });
      ack({ ok: true });
      const timeLimit = room.problem?.timeLimit || 2;
      let result;
      if (mode === "custom") {
        result = { mode, input: customInput, ...(await runCode({ language, code, input: customInput, timeLimit })) };
      } else {
        const samples = (room.problem?.samples || []).map((sample) => ({ input: sample.input, expected: sample.output }));
        const graded = await runTests({ language, code, tests: samples, timeLimit });
        result = {
          mode,
          compileError: graded.compileError,
          verdict: graded.compileError ? "compilation_error" : graded.tests.find((test) => test.verdict !== "accepted")?.verdict || "accepted",
          tests: graded.tests.map((test, index) => ({ ...test, input: samples[index].input, expected: samples[index].expected })),
        };
      }
      namespace.to(room.id).emit("run-result", { by, language, result, runs: { used: room.runsUsed, max: LIMITS.roomRuns } });
      return undefined;
    } catch (error) {
      if (counted) {
        // The code never ran (service down or busy): give the run back.
        await MockInterview.updateOne({ _id: room.id, "room.runsUsed": { $gt: 0 } }, { $inc: { "room.runsUsed": -1 } }).catch(() => {});
        room.runsUsed = Math.max(0, room.runsUsed - 1);
      }
      const message = error instanceof JudgeError ? error.message : "The run failed. Please try again.";
      if (!(error instanceof JudgeError)) logError("run", error);
      namespace.to(room.id).emit("run-error", { message, runs: { used: room.runsUsed, max: LIMITS.roomRuns } });
      return ack({ error: message });
    } finally {
      room.running = false;
    }
  });

  // The referrer can end the interview before the time runs out.
  socket.on("end", async (_input, ack = () => {}) => {
    const room = current();
    if (!room) return ack({ error: "The room is closed." });
    if (socket.data.role !== "referrer") return ack({ error: "Only the interviewer can end the interview." });
    ack({ ok: true });
    await finish(room.id, { early: true }).catch((error) => logError("end", error));
    return undefined;
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.room || "");
    if (!room) return;
    room.online[socket.data.role]?.delete(socket.id);
    namespace.to(room.id).emit("presence", presence(room));
    // Nobody left: save now and drop the in-memory copy (it is loaded again on the next join).
    if (!room.closing && room.online.referrer.size === 0 && room.online.seeker.size === 0) {
      save(room)
        .catch((error) => logError("save", error))
        .finally(() => {
          if (room.online.referrer.size === 0 && room.online.seeker.size === 0 && !room.closing) forget(room);
        });
    }
  });
}

function logError(action, error) {
  console.error(`Mock interview room: ${action} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code: error?.code,
  });
}

// Called once from server.js with the HTTP server.
function attachMockInterviewRooms(httpServer) {
  const io = new Server(httpServer, { cors: getCorsOptions(), maxHttpBufferSize: 256 * 1024 });
  namespace = io.of("/mock-interviews");
  namespace.use(authenticate);
  namespace.on("connection", onConnection);
  return io;
}

// On shutdown: save every open room and disconnect everyone.
async function closeMockInterviewRooms() {
  await Promise.all([...rooms.values()].map((room) => save(room).catch(() => {})));
  for (const room of rooms.values()) forget(room);
  if (namespace) namespace.disconnectSockets(true);
}

module.exports = { attachMockInterviewRooms, closeMockInterviewRooms };
