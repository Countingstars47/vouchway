const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const {
  authorizeRoles,
  requireApprovedReferrer,
} = require("../../middleware/authorization.middleware");
const { LIMITS } = require("./constants");
const problems = require("./problem.controller");

// Mounted at /api/problems. Coding Problem Bank (Member 5).
// Anyone signed in can browse; approved referrers write; job seekers bookmark.
const router = express.Router();

// Hidden tests too big to type are uploaded as plain text (up to 1 MB).
const testFileBody = express.text({ type: "text/plain", limit: LIMITS.testFileBytesMax });

router.use(authenticateToken);
router.post("/test-files", requireApprovedReferrer, testFileBody, problems.uploadTestFile);
router.get("/test-files/:id", requireApprovedReferrer, problems.downloadTestFile);
router.get("/meta", problems.getMeta);
router.get("/facets", problems.getFacets);
router.get("/", problems.listProblems);
router.post("/", requireApprovedReferrer, problems.createProblem);
router.post("/:id/bookmark", authorizeRoles("job_seeker"), problems.addBookmark);
router.delete("/:id/bookmark", authorizeRoles("job_seeker"), problems.removeBookmark);
router.put("/:id", requireApprovedReferrer, problems.updateProblem);
router.delete("/:id", requireApprovedReferrer, problems.deleteProblem);
router.get("/:slug", problems.getProblem);

// A test file over 1 MB is stopped before it reaches the controller.
router.use((error, _request, response, next) => {
  if (error?.type === "entity.too.large") {
    return response.status(413).json({ message: "Test files must be 1 MB or smaller." });
  }
  return next(error);
});

module.exports = router;
