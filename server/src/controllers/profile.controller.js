const bcrypt = require("bcrypt");
const User = require("../models/User");
const {
  PASSWORD_RULE_MESSAGE,
  isLinkedInProfile,
  isPlainObject,
  isValidPassword,
  logError,
  readText,
} = require("../utils/commonInput");

const BCRYPT_ROUNDS = 12;

// Fields each role may edit. Username, email, role and company are fixed.
const EDITABLE_FIELDS = {
  all: [
    { field: "fullName", label: "Full name", maxLength: 120, required: true },
    { field: "headline", label: "Headline", maxLength: 200 },
    { field: "city", label: "City", maxLength: 100 },
    { field: "phone", label: "Phone", maxLength: 32 },
  ],
  referrer: [
    { field: "jobTitle", label: "Job title", maxLength: 120, required: true },
    { field: "team", label: "Team", maxLength: 120 },
    {
      field: "linkedinProfile",
      label: "LinkedIn profile",
      maxLength: 2048,
      required: true,
    },
  ],
};

// The user's own profile, including the private fields that toJSON() hides.
function formatProfile(user) {
  return {
    _id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    role: user.role,
    headline: user.headline || "",
    city: user.city || "",
    phone: user.phone || "",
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

function findProfile(userId) {
  return User.findById(userId).populate("company", "name").lean();
}

// GET /api/users/me
async function getMyProfile(request, response) {
  try {
    const user = await findProfile(request.user._id);
    if (!user) {
      return response.status(404).json({ message: "Account not found." });
    }
    return response.status(200).json({ profile: formatProfile(user) });
  } catch (error) {
    logError("Profile lookup failed.", error);
    return response
      .status(500)
      .json({ message: "Unable to load your profile. Please try again." });
  }
}

function validateProfileUpdate(body, role) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object." };
  }

  const rules = [
    ...EDITABLE_FIELDS.all,
    ...(role === "referrer" ? EDITABLE_FIELDS.referrer : []),
  ];
  const allowed = new Set(rules.map((rule) => rule.field));
  const blockedField = Object.keys(body).find((field) => !allowed.has(field));
  if (blockedField) {
    return { error: `${blockedField} cannot be changed here.` };
  }

  const changes = {};
  for (const rule of rules) {
    if (!Object.prototype.hasOwnProperty.call(body, rule.field)) continue;

    const result = readText(body, rule.field, rule.label, rule);
    if (result.error) return result;
    changes[rule.field] = result.value;
  }

  if (
    changes.linkedinProfile !== undefined &&
    !isLinkedInProfile(changes.linkedinProfile)
  ) {
    return { error: "LinkedIn profile must be a valid LinkedIn profile URL." };
  }

  if (Object.keys(changes).length === 0) {
    return { error: "Send at least one field to update." };
  }

  return { value: changes };
}

// PATCH /api/users/me
async function updateMyProfile(request, response) {
  const validation = validateProfileUpdate(request.body, request.user.role);
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  try {
    const user = await User.findById(request.user._id);
    if (!user) {
      return response.status(404).json({ message: "Account not found." });
    }

    for (const [field, value] of Object.entries(validation.value)) {
      user.set(field, value);
    }
    await user.save();

    const updated = await findProfile(user._id);
    return response.status(200).json({
      message: "Profile updated.",
      profile: formatProfile(updated),
    });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return response.status(400).json({ message: "Profile data is invalid." });
    }
    logError("Profile update failed.", error);
    return response
      .status(500)
      .json({ message: "Unable to update your profile. Please try again." });
  }
}

// PATCH /api/users/me/password
async function changeMyPassword(request, response) {
  const body = request.body;
  if (!isPlainObject(body)) {
    return response
      .status(400)
      .json({ message: "Request body must be a JSON object." });
  }

  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== "string" || currentPassword.length === 0) {
    return response
      .status(400)
      .json({ message: "Current password is required." });
  }
  if (!isValidPassword(newPassword)) {
    return response
      .status(400)
      .json({ message: `New ${PASSWORD_RULE_MESSAGE.replace(/^P/, "p")}` });
  }
  if (newPassword === currentPassword) {
    return response.status(400).json({
      message: "New password must be different from the current password.",
    });
  }

  try {
    const user = await User.findById(request.user._id).select("+passwordHash");
    if (!user) {
      return response.status(404).json({ message: "Account not found." });
    }

    const matches =
      Buffer.byteLength(currentPassword, "utf8") <= 72 &&
      (await bcrypt.compare(currentPassword, user.passwordHash));
    if (!matches) {
      return response
        .status(400)
        .json({ message: "Current password is incorrect." });
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await user.save();

    return response.status(200).json({ message: "Password changed." });
  } catch (error) {
    logError("Password change failed.", error);
    return response
      .status(500)
      .json({ message: "Unable to change your password. Please try again." });
  }
}

module.exports = {
  changeMyPassword,
  formatProfile,
  getMyProfile,
  updateMyProfile,
  validateProfileUpdate,
};
