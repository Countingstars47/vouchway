const mongoose = require("mongoose");
const { DURATIONS, LIMITS, STATUSES } = require("../constants");
const { LANGUAGES } = require("../../code-runner/constants");

const ROLES = ["referrer", "seeker"];

const chatSchema = new mongoose.Schema(
  {
    from: { type: String, enum: ROLES, required: true },
    text: { type: String, required: true, maxlength: LIMITS.chatMax },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const mark = { type: Number, min: 1, max: 5, required: true };
const scorecardSchema = new mongoose.Schema(
  {
    problemSolving: mark,
    codeQuality: mark,
    communication: mark,
    average: { type: Number, required: true }, // of the three marks, one decimal
    note: { type: String, required: true, maxlength: LIMITS.noteMax }, // what to improve
    wouldRefer: { type: Boolean, required: true }, // "Would you refer this person?" Yes / Not yet
    submittedAt: { type: Date, required: true },
  },
  { _id: false },
);

// One mock interview between a verified referrer (the interviewer) and a job seeker.
const mockInterviewSchema = new mongoose.Schema(
  {
    referrer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seeker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
    referralRequest: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralRequest" }, // when invited from one
    startsAt: { type: Date, required: true },
    durationMinutes: { type: Number, enum: DURATIONS, required: true },
    endsAt: { type: Date, required: true }, // startsAt + duration
    callLink: { type: String, trim: true, maxlength: LIMITS.callLinkMax }, // Google Meet / Zoom, optional
    status: { type: String, enum: STATUSES, required: true, default: "invited" },

    answeredAt: { type: Date }, // accepted or declined
    declineMessage: { type: String, maxlength: LIMITS.messageMax },
    cancelledAt: { type: Date },
    cancelledBy: { type: String, enum: ROLES },
    cancelMessage: { type: String, maxlength: LIMITS.messageMax },

    // When each person first joined the room (both must join for "completed").
    joined: {
      referrer: { type: Date },
      seeker: { type: Date },
    },

    // The shared editor, saved every few seconds while the room is open.
    room: {
      language: { type: String, enum: Object.keys(LANGUAGES), default: "cpp" },
      code: { type: String, default: "" },
      controller: { type: String, enum: ROLES, default: "seeker" }, // who is typing
      runsUsed: { type: Number, default: 0, min: 0 },
      savedAt: { type: Date },
    },
    chat: { type: [chatSchema], default: [] },

    endedAt: { type: Date }, // when the room closed
    endedEarly: { type: Boolean, default: false },

    scorecard: { type: scorecardSchema, default: undefined },
  },
  { timestamps: true },
);

mockInterviewSchema.index({ referrer: 1, startsAt: -1 });
mockInterviewSchema.index({ seeker: 1, startsAt: -1 });
mockInterviewSchema.index({ status: 1, startsAt: 1 });

module.exports = mongoose.models.MockInterview || mongoose.model("MockInterview", mockInterviewSchema);
