const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles, requireApprovedReferrer } = require("../../middleware/authorization.middleware");
const interviews = require("./interview.controller");

// /api/mock-interviews (Member 5, Module 3). The live room itself is a Socket.io connection
// (room.socket.js); these are the invitations, the lists and the scorecard.
const router = express.Router();

router.use(authenticateToken);
const either = (request, response, next) =>
  request.user.role === "job_seeker" ? next() : requireApprovedReferrer(request, response, next);

// Setting one up (verified referrers)
router.get("/seekers", requireApprovedReferrer, interviews.searchSeekers);
router.get("/seekers/:id", requireApprovedReferrer, interviews.getSeeker);
router.get("/problems", requireApprovedReferrer, interviews.listProblems);
router.post("/", requireApprovedReferrer, interviews.createInterview);

// Both sides
router.get("/", either, interviews.listInterviews);
router.get("/:id", either, interviews.getInterview);
router.post("/:id/cancel", either, interviews.cancelInterview);

// The job seeker answers the invitation
router.post("/:id/accept", authorizeRoles("job_seeker"), interviews.acceptInterview);
router.post("/:id/decline", authorizeRoles("job_seeker"), interviews.declineInterview);

// The referrer's scorecard, within 7 days
router.post("/:id/scorecard", requireApprovedReferrer, interviews.submitScorecard);

module.exports = router;
