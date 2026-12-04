const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const {
  authorizeRoles,
  requireApprovedReferrer,
} = require("../../middleware/authorization.middleware");
const problems = require("./problem.controller");

// Mounted at /api/problems. Coding Problem Bank (Member 5).
// Anyone signed in can browse; approved referrers write; job seekers bookmark.
const router = express.Router();

router.use(authenticateToken);
router.get("/meta", problems.getMeta);
router.get("/facets", problems.getFacets);
router.get("/", problems.listProblems);
router.post("/", requireApprovedReferrer, problems.createProblem);
router.post("/:id/bookmark", authorizeRoles("job_seeker"), problems.addBookmark);
router.delete("/:id/bookmark", authorizeRoles("job_seeker"), problems.removeBookmark);
router.put("/:id", requireApprovedReferrer, problems.updateProblem);
router.delete("/:id", requireApprovedReferrer, problems.deleteProblem);
router.get("/:slug", problems.getProblem);

module.exports = router;
