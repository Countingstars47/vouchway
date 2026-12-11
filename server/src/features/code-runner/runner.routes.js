const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles, requireApprovedReferrer } = require("../../middleware/authorization.middleware");
const runner = require("./runner.controller");

// Mounted at /api/code-runner. Online Code Runner (Member 5, Module 2).
const router = express.Router();

router.use(authenticateToken);
router.get("/meta", runner.getMeta);
router.get("/problems/:id/stats", runner.getStats);
router.post("/problems/:id/run", runner.runProblem); // job seekers and the problem's author
router.post("/problems/:id/submit", authorizeRoles("job_seeker"), runner.submitProblem);
router.post("/problems/:id/author-test", requireApprovedReferrer, runner.authorTest);
router.get("/submissions", authorizeRoles("job_seeker"), runner.listSubmissions);
router.get("/submissions/:id", authorizeRoles("job_seeker"), runner.getSubmission);

module.exports = router;
