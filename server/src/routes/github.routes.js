const express = require("express");
const { authenticateToken } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/authorization.middleware");
const controller = require("../controllers/github.controller");

// Mounted at /api/github (logged-in job seekers only).
const router = express.Router();

router.use(authenticateToken, authorizeRoles("job_seeker"));
router.post("/import", controller.importRepos);
router.post("/refresh", controller.refresh);
router.get("/:username/repos", controller.listRepos);

module.exports = router;
