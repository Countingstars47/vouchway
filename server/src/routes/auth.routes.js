const express = require("express");
const {
  loginUser,
  registerUser,
} = require("../controllers/auth.controller");
const { authenticateToken } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/me", authenticateToken, (request, response) => {
  return response.status(200).json({ user: request.user });
});

module.exports = router;
