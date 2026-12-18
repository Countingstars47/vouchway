const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles } = require("../../middleware/authorization.middleware");
const progress = require("./progress.controller");

// /api/progress (Member 5, Module 3): a job seeker's coding progress, and the weekly leaderboard.
const router = express.Router();

router.use(authenticateToken);
router.get("/", authorizeRoles("job_seeker"), progress.getProgress);
router.get("/leaderboard", progress.getLeaderboard);

module.exports = router;
