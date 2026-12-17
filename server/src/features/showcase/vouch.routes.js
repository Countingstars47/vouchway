const express = require("express");
const { authenticateToken } = require("../../middleware/auth.middleware");
const { authorizeRoles, requireApprovedReferrer } = require("../../middleware/authorization.middleware");
const vouches = require("./vouch.controller");

// Mounted at /api/vouches (Member 3).
const router = express.Router();

router.use(authenticateToken);

// Requests to me: verified referrers only.
const inboxRouter = express.Router();
inboxRouter.use(requireApprovedReferrer);
inboxRouter.get("/", vouches.inbox);
inboxRouter.post("/:id/accept", vouches.accept);
inboxRouter.post("/:id/decline", vouches.decline);
router.use("/inbox", inboxRouter);

// My requests: job seekers only.
router.use(authorizeRoles("job_seeker"));
router.get("/referrers", vouches.searchReferrers);
router.get("/", vouches.listMine);
router.post("/", vouches.requestVouch);
router.patch("/:id/visibility", vouches.setVisibility);
router.delete("/:id", vouches.cancel);

module.exports = router;
