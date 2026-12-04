const express = require("express");
const {
  changeMyPassword,
  getMyProfile,
  updateMyProfile,
} = require("../controllers/profile.controller");
const { authenticateToken } = require("../middleware/auth.middleware");

// Mounted at /api/users (any signed-in user, for their own profile).
const router = express.Router();

router.use(authenticateToken);
router.get("/me", getMyProfile);
router.patch("/me", updateMyProfile);
router.patch("/me/password", changeMyPassword);

module.exports = router;
