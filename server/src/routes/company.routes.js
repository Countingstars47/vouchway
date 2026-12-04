const express = require("express");
const { listActiveCompanies } = require("../controllers/company.controller");

// Mounted at /api/companies (public, used by the registration form).
const router = express.Router();

router.get("/", listActiveCompanies);

module.exports = router;
