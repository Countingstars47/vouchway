const express = require("express");
const {
  createResume,
  downloadResumePdf,
  deleteResume,
  getResume,
  listResumes,
  updateResume,
} = require("../controllers/resume.controller");
const { authenticateToken } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/authorization.middleware");

const router = express.Router();

router.use(authenticateToken, authorizeRoles("job_seeker"));
router.post("/", createResume);
router.get("/", listResumes);
router.get("/:id/pdf", downloadResumePdf);
router.get("/:id", getResume);
router.patch("/:id", updateResume);
router.delete("/:id", deleteResume);

module.exports = router;
