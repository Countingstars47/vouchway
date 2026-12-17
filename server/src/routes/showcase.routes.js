const express = require("express");
const { publicShowcase } = require("../controllers/project.controller");
const { recordVisit } = require("../features/showcase/visit.controller");

// Mounted at /api/showcase (public, no login).
const router = express.Router();

router.get("/:username", publicShowcase);
router.post("/:username/visit", recordVisit); // Showcase Insights

module.exports = router;
