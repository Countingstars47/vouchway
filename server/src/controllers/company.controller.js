const Company = require("../models/Company");
const { logError } = require("../utils/commonInput");

// GET /api/companies (public): active companies for the registration dropdown.
async function listActiveCompanies(_request, response) {
  try {
    const companies = await Company.find({ isActive: true })
      .select("name")
      .lean();

    companies.sort((left, right) => left.name.localeCompare(right.name));

    return response.status(200).json({
      companies: companies.map((company) => ({
        _id: company._id.toString(),
        name: company.name,
      })),
    });
  } catch (error) {
    logError("Company list failed.", error);
    return response
      .status(500)
      .json({ message: "Unable to load companies. Please try again." });
  }
}

module.exports = { listActiveCompanies };
