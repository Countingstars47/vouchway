const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles } = require("../../middleware/authorization.middleware");
const interview = require("./interview.controller");

const router = express.Router();

router.use(authenticateToken, authorizeRoles("job_seeker"));
router.get("/resumes", interview.listResumes);
router.get("/sessions", interview.listSessions);
router.post("/sessions", interview.generateSession);
router.get("/sessions/:id", interview.getSession);
router.post("/sessions/:id/submit", interview.submitAnswers);

module.exports = router;
