const Company = require("../models/Company");
const User = require("../models/User");
const {
  escapeRegex,
  isObjectId,
  isPlainObject,
  logError,
  readText,
} = require("../utils/commonInput");

const REFERRER_STATUSES = ["pending", "approved", "rejected"];
const ACCOUNT_STATUSES = ["active", "suspended"];
const ROLES = ["job_seeker", "referrer", "admin"];
const LIST_LIMIT = 200;

// Admins see email and phone, which toJSON() hides from everyone else.
function formatUser(user) {
  return {
    _id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone || "",
    role: user.role,
    company: user.company
      ? { _id: user.company._id.toString(), name: user.company.name }
      : null,
    jobTitle: user.jobTitle || "",
    team: user.team || "",
    linkedinProfile: user.linkedinProfile || "",
    verificationStatus: user.verificationStatus,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };
}

function fail(response, status, message) {
  return response.status(status).json({ message });
}

function serverError(response, label, error) {
  logError(`Admin ${label} failed.`, error);
  return fail(response, 500, "Something went wrong. Please try again.");
}

async function findUserForAdmin(userId) {
  return User.findById(userId).populate("company", "name").lean();
}

// GET /api/admin/referrers?status=pending|approved|rejected
async function listReferrers(request, response) {
  const { status } = request.query;
  if (status !== undefined && !REFERRER_STATUSES.includes(status)) {
    return fail(response, 400, "Status must be pending, approved or rejected.");
  }

  try {
    const filter = { role: "referrer" };
    if (status) filter.verificationStatus = status;

    const referrers = await User.find(filter)
      .populate("company", "name")
      .sort({ createdAt: -1 })
      .limit(LIST_LIMIT)
      .lean();

    return response
      .status(200)
      .json({ referrers: referrers.map((user) => formatUser(user)) });
  } catch (error) {
    return serverError(response, "referrer list", error);
  }
}

// PATCH /api/admin/referrers/:id/verification  { status: "approved" | "rejected" }
async function setReferrerVerification(request, response) {
  if (!isObjectId(request.params.id)) {
    return fail(response, 400, "Invalid user id.");
  }
  const status = request.body?.status;
  if (status !== "approved" && status !== "rejected") {
    return fail(response, 400, "Status must be approved or rejected.");
  }

  try {
    const user = await User.findById(request.params.id);
    if (!user || user.role !== "referrer") {
      return fail(response, 404, "Referrer not found.");
    }

    user.verificationStatus = status;
    await user.save();

    return response.status(200).json({
      message:
        status === "approved" ? "Referrer approved." : "Referrer rejected.",
      user: formatUser(await findUserForAdmin(user._id)),
    });
  } catch (error) {
    return serverError(response, "referrer verification", error);
  }
}

// GET /api/admin/users?search=&role=&status=
async function listUsers(request, response) {
  const { search, role, status } = request.query;
  if (role !== undefined && !ROLES.includes(role)) {
    return fail(response, 400, "Role must be job_seeker, referrer or admin.");
  }
  if (status !== undefined && !ACCOUNT_STATUSES.includes(status)) {
    return fail(response, 400, "Status must be active or suspended.");
  }
  if (search !== undefined && (typeof search !== "string" || search.length > 100)) {
    return fail(response, 400, "Search must be 100 characters or fewer.");
  }

  try {
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.accountStatus = status;
    if (search && search.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { fullName: pattern },
        { username: pattern },
        { email: pattern },
      ];
    }

    const users = await User.find(filter)
      .populate("company", "name")
      .sort({ createdAt: -1 })
      .limit(LIST_LIMIT)
      .lean();

    return response
      .status(200)
      .json({ users: users.map((user) => formatUser(user)) });
  } catch (error) {
    return serverError(response, "user list", error);
  }
}

// PATCH /api/admin/users/:id/status  { accountStatus: "active" | "suspended" }
async function setUserStatus(request, response) {
  if (!isObjectId(request.params.id)) {
    return fail(response, 400, "Invalid user id.");
  }
  const accountStatus = request.body?.accountStatus;
  if (!ACCOUNT_STATUSES.includes(accountStatus)) {
    return fail(response, 400, "Account status must be active or suspended.");
  }
  if (request.params.id === request.user._id) {
    return fail(response, 400, "You cannot change your own account status.");
  }

  try {
    const user = await User.findById(request.params.id);
    if (!user) {
      return fail(response, 404, "User not found.");
    }
    if (user.role === "admin") {
      return fail(response, 403, "Admin accounts cannot be suspended here.");
    }

    user.accountStatus = accountStatus;
    await user.save();

    return response.status(200).json({
      message:
        accountStatus === "suspended" ? "Account suspended." : "Account restored.",
      user: formatUser(await findUserForAdmin(user._id)),
    });
  } catch (error) {
    return serverError(response, "user status", error);
  }
}

function formatCompany(company, referrerCount = 0) {
  return {
    _id: company._id.toString(),
    name: company.name,
    isActive: company.isActive !== false,
    referrerCount,
    createdAt: company.createdAt,
  };
}

async function nameTaken(name, exceptId) {
  const filter = { name: new RegExp(`^${escapeRegex(name)}$`, "i") };
  if (exceptId) filter._id = { $ne: exceptId };
  return Boolean(await Company.exists(filter));
}

// GET /api/admin/companies (active and inactive, with referrer counts)
async function listCompanies(_request, response) {
  try {
    const [companies, referrers] = await Promise.all([
      Company.find({}).lean(),
      User.find({ role: "referrer" }).select("company").lean(),
    ]);

    const counts = new Map();
    for (const referrer of referrers) {
      const key = referrer.company?.toString();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }

    companies.sort((left, right) => left.name.localeCompare(right.name));
    return response.status(200).json({
      companies: companies.map((company) =>
        formatCompany(company, counts.get(company._id.toString()) || 0),
      ),
    });
  } catch (error) {
    return serverError(response, "company list", error);
  }
}

// POST /api/admin/companies  { name }
async function createCompany(request, response) {
  if (!isPlainObject(request.body)) {
    return fail(response, 400, "Request body must be a JSON object.");
  }
  const name = readText(request.body, "name", "Company name", {
    maxLength: 120,
    required: true,
  });
  if (name.error) return fail(response, 400, name.error);

  try {
    if (await nameTaken(name.value)) {
      return fail(response, 409, "A company with this name already exists.");
    }

    const company = await Company.create({ name: name.value, isActive: true });
    return response
      .status(201)
      .json({ message: "Company added.", company: formatCompany(company) });
  } catch (error) {
    if (error?.code === 11000) {
      return fail(response, 409, "A company with this name already exists.");
    }
    return serverError(response, "company create", error);
  }
}

// PATCH /api/admin/companies/:id  { name?, isActive? }
async function updateCompany(request, response) {
  if (!isObjectId(request.params.id)) {
    return fail(response, 400, "Invalid company id.");
  }
  const body = request.body;
  if (!isPlainObject(body)) {
    return fail(response, 400, "Request body must be a JSON object.");
  }

  const changes = {};
  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    const name = readText(body, "name", "Company name", {
      maxLength: 120,
      required: true,
    });
    if (name.error) return fail(response, 400, name.error);
    changes.name = name.value;
  }
  if (Object.prototype.hasOwnProperty.call(body, "isActive")) {
    if (typeof body.isActive !== "boolean") {
      return fail(response, 400, "isActive must be true or false.");
    }
    changes.isActive = body.isActive;
  }
  if (Object.keys(changes).length === 0) {
    return fail(response, 400, "Send a new name or isActive.");
  }

  try {
    const company = await Company.findById(request.params.id);
    if (!company) {
      return fail(response, 404, "Company not found.");
    }
    if (changes.name && (await nameTaken(changes.name, company._id))) {
      return fail(response, 409, "A company with this name already exists.");
    }

    company.set(changes);
    await company.save();

    return response.status(200).json({
      message: "Company updated.",
      company: formatCompany(company),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return fail(response, 409, "A company with this name already exists.");
    }
    return serverError(response, "company update", error);
  }
}

module.exports = {
  createCompany,
  listCompanies,
  listReferrers,
  listUsers,
  setReferrerVerification,
  setUserStatus,
  updateCompany,
};
