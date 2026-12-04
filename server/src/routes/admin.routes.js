const express = require("express");
const admin = require("../controllers/admin.controller");
const { authenticateToken } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/authorization.middleware");

// Mounted at /api/admin (admins only).
const router = express.Router();

router.use(authenticateToken, authorizeRoles("admin"));
router.get("/referrers", admin.listReferrers);
router.patch("/referrers/:id/verification", admin.setReferrerVerification);
router.get("/users", admin.listUsers);
router.patch("/users/:id/status", admin.setUserStatus);
router.get("/companies", admin.listCompanies);
router.post("/companies", admin.createCompany);
router.patch("/companies/:id", admin.updateCompany);

module.exports = router;
