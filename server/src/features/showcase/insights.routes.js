const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles } = require("../../middleware/authorization.middleware");
const { insights } = require("./visit.controller");

// Mounted at /api/insights (Member 3): a job seeker's own showcase numbers.
const router = express.Router();

router.get("/", authenticateToken, authorizeRoles("job_seeker"), insights);

module.exports = router;
