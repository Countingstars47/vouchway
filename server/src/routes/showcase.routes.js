const express = require("express");
const { publicShowcase } = require("../controllers/project.controller");

// Mounted at /api/showcase (public, no login).
const router = express.Router();

router.get("/:username", publicShowcase);

module.exports = router;
