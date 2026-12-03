const express = require("express");
const { authenticateToken } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/authorization.middleware");
const controller = require("../controllers/project.controller");

// Mounted at /api/projects (logged-in job seekers only).
const router = express.Router();

router.use(authenticateToken, authorizeRoles("job_seeker"));
router.get("/", controller.listMine);
router.post("/", controller.create);
router.patch("/reorder", controller.reorder); // keep before "/:id"
router.put("/:id", controller.update);
router.patch("/:id/visibility", controller.setVisibility);
router.delete("/:id", controller.remove);

module.exports = router;
