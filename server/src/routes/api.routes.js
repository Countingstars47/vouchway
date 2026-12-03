const express = require("express");
const authRoutes = require("./auth.routes");
const healthRoutes = require("./health.routes");
const resumeRoutes = require("./resume.routes");

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/health", healthRoutes);
router.use("/resumes", resumeRoutes);

module.exports = router;
