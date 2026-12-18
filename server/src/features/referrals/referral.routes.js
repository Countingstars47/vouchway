const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles, requireApprovedReferrer } = require("../../middleware/authorization.middleware");
const { LIMITS } = require("./constants");
const referrals = require("./referral.controller");
const inbox = require("./inbox.controller");
const outcomes = require("./outcomes.controller");

// Mounted at /api/referrals (Member 4).
const router = express.Router();
const pdfBody = express.raw({ type: "application/pdf", limit: LIMITS.resumeBytes });

router.use(authenticateToken);

// Referrer Inbox: verified referrers only.
const inboxRouter = express.Router();
inboxRouter.use(requireApprovedReferrer);
inboxRouter.get("/", inbox.listInbox);
inboxRouter.get("/settings", inbox.getSettings);
inboxRouter.put("/settings", inbox.updateSettings);
inboxRouter.get("/stats", outcomes.getReferrerStats);
inboxRouter.get("/:id", inbox.getInboxRequest);
inboxRouter.get("/:id/resume", inbox.getInboxResume);
inboxRouter.post("/:id/accept", inbox.acceptRequest);
inboxRouter.post("/:id/decline", inbox.declineRequest);
inboxRouter.post("/:id/decision", outcomes.recordDecision);
router.use("/inbox", inboxRouter);

// Referral Request Builder: job seekers only.
router.use(authorizeRoles("job_seeker"));

router.get("/companies", referrals.listCompanies);
router.get("/companies/:id/referrers", referrals.listReferrers);

router.get("/resumes", referrals.listResumes);
router.post("/resumes", pdfBody, referrals.uploadResume);
router.get("/resumes/:id/file", referrals.downloadResume);

router.get("/tracker", outcomes.getTracker);
router.get("/", referrals.listRequests);
router.post("/", referrals.createDraft);
router.get("/:id", referrals.getRequest);
router.put("/:id", referrals.updateDraft);
router.delete("/:id", referrals.deleteDraft);
router.post("/:id/send", referrals.sendRequest);
router.post("/:id/copy", referrals.copyRequest);
router.get("/:id/resend-options", referrals.resendOptions);
router.post("/:id/resend", referrals.resendRequest);
router.post("/:id/result", outcomes.updateResult);

// A PDF over 2 MB is stopped before it reaches the controller.
router.use((error, _request, response, next) => {
  if (error?.type === "entity.too.large") {
    return response.status(413).json({ message: "Resume must be 2 MB or smaller." });
  }
  return next(error);
});

module.exports = router;
