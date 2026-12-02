const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const controller = require("../controllers/project.controller");

// Mounted at /api/projects (owner only).
const router = express.Router();

router.use(requireAuth);
router.get("/", controller.listMine);
router.post("/", controller.create);
router.patch("/reorder", controller.reorder); // keep before "/:id"
router.put("/:id", controller.update);
router.patch("/:id/visibility", controller.setVisibility);
router.delete("/:id", controller.remove);

module.exports = router;
