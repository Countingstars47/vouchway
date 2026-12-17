const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles } = require("../../middleware/authorization.middleware");
const fitCheck = require("./fitCheck.controller");

const router = express.Router();

router.get("/shared/:token", fitCheck.getSharedReport);
router.use(authenticateToken, authorizeRoles("job_seeker"));
router.get("/resumes", fitCheck.listResumes);
router.get("/", fitCheck.listReports);
router.post("/", fitCheck.createReport);
router.post("/:id/share", fitCheck.createShareLink);
router.delete("/:id/share", fitCheck.revokeShareLink);
router.post("/:id/coach", fitCheck.generateResumeCoach);
router.post("/:id/coach/save", fitCheck.saveCoachedResume);
router.get("/:id", fitCheck.getReport);

module.exports = router;
