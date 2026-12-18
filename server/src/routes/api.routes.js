const express = require("express");

const authRoutes = require("./auth.routes");
const companyRoutes = require("./company.routes");
const profileRoutes = require("./profile.routes");
const adminRoutes = require("./admin.routes");
const problemRoutes = require("../features/coding/problem.routes");
const codeRunnerRoutes = require("../features/code-runner/runner.routes");
const referralRoutes = require("../features/referrals/referral.routes");
const healthRoutes = require("./health.routes");
const resumeRoutes = require("./resume.routes");
const projectRoutes = require("./project.routes");
const showcaseRoutes = require("./showcase.routes");
const githubRoutes = require("./github.routes");
const jobRoutes = require("./job.routes");
const remoteJobRoutes = require("../features/remoteJobs/remoteJob.routes");
const alertRoutes = require("../features/jobAlerts/alert.routes");
const salaryRoutes = require("../features/salaryInsights/salary.routes");
const vouchRoutes = require("../features/showcase/vouch.routes");
const insightsRoutes = require("../features/showcase/insights.routes");
const fitCheckRoutes = require("../features/fit-check/fitCheck.routes");
const mockInterviewRoutes = require("../features/mock-interviews/mockInterview.routes");
const progressRoutes = require("../features/progress/progress.routes");

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/companies", companyRoutes);
router.use("/users", profileRoutes);
router.use("/admin", adminRoutes);
router.use("/problems", problemRoutes);
router.use("/code-runner", codeRunnerRoutes);
router.use("/referrals", referralRoutes);
router.use("/health", healthRoutes);
router.use("/resumes", resumeRoutes);
router.use("/projects", projectRoutes);
router.use("/showcase", showcaseRoutes);
router.use("/github", githubRoutes);
router.use("/jobs", jobRoutes);
router.use("/remote-jobs", remoteJobRoutes);
router.use("/job-alerts", alertRoutes);
router.use("/salary-insights", salaryRoutes);
router.use("/fit-check", fitCheckRoutes);
router.use("/vouches", vouchRoutes);
router.use("/insights", insightsRoutes);
router.use("/mock-interviews", mockInterviewRoutes);
router.use("/progress", progressRoutes);

module.exports = router;
