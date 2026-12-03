const mongoose = require("mongoose");
const Resume = require("../models/Resume");
const {
  ResumePdfError,
  generateResumePdf,
} = require("../services/resumePdf.service");

const PERSONAL_INFO_FIELDS = {
  fullName: 120,
  email: 254,
  phone: 32,
  location: 160,
  linkedin: 2048,
  portfolio: 2048,
  github: 2048,
};
const URL_FIELDS = new Set([
  "linkedin",
  "portfolio",
  "github",
  "projectUrl",
  "githubUrl",
  "credentialUrl",
]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SKILL_FIELDS = new Set(["languages", "frameworks", "tools"]);
const ENTRY_FIELDS = {
  education: {
    institution: 200,
    degree: 160,
    fieldOfStudy: 160,
    startDate: "date",
    endDate: "date",
    currentlyStudying: "boolean",
    description: 3000,
  },
  workExperience: {
    company: 200,
    jobTitle: 160,
    employmentType: 80,
    location: 160,
    startDate: "date",
    endDate: "date",
    currentlyWorking: "boolean",
    responsibilities: 5000,
    description: 3000,
  },
  projects: {
    name: 160,
    description: 3000,
    technologies: "stringArray",
    projectUrl: 2048,
    githubUrl: 2048,
    startDate: "date",
    endDate: "date",
  },
  achievements: {
    title: 200,
    issuer: 200,
    date: "date",
    description: 3000,
    credentialUrl: 2048,
  },
};
const TOP_LEVEL_FIELDS = new Set([
  "title",
  "personalInfo",
  "summary",
  ...Object.keys(ENTRY_FIELDS),
  "skills",
]);
const TOP_LEVEL_STRINGS = { title: 120, summary: 5000 };

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalid(message) {
  return { error: message };
}

function sanitizeString(value, label, maxLength) {
  if (typeof value !== "string") {
    return invalid(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return invalid(`${label} must be ${maxLength} characters or fewer.`);
  }
  return { value: trimmed };
}

function sanitizeUrl(value, label, maxLength) {
  const validation = sanitizeString(value, label, maxLength);
  if (validation.error || !validation.value) return validation;
  try {
    const url = new URL(validation.value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return validation;
    }
  } catch {
    return invalid(`${label} must be a valid HTTP or HTTPS URL.`);
  }
  return invalid(`${label} must be a valid HTTP or HTTPS URL.`);
}

function sanitizeEmail(value, label, maxLength) {
  const validation = sanitizeString(value, label, maxLength);
  if (
    validation.error ||
    !validation.value ||
    EMAIL_PATTERN.test(validation.value)
  ) {
    return validation;
  }
  return invalid(`${label} must be a valid email address.`);
}

function sanitizeDate(value, label) {
  if (value === "" || value === null) return { value: null };
  if (
    typeof value !== "string" ||
    Number.isNaN(Date.parse(value))
  ) {
    return invalid(`${label} must be a valid date.`);
  }
  return { value: new Date(value) };
}

function sanitizeStringArray(value, label) {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    return invalid(`${label} must be an array of strings.`);
  }
  return { value: value.map((entry) => entry.trim()).filter(Boolean) };
}

function sanitizeFields(source, fields, label, allowId = false) {
  const result = {};
  const allowedFields = new Set([...Object.keys(fields), ...(allowId ? ["_id"] : [])]);
  const unknownField = Object.keys(source).find((field) => !allowedFields.has(field));
  if (unknownField) return invalid(`${label} contains an unsupported field.`);

  if (allowId && Object.prototype.hasOwnProperty.call(source, "_id")) {
    if (
      typeof source._id !== "string" ||
      !mongoose.isValidObjectId(source._id)
    ) {
      return invalid(`${label} contains an invalid entry ID.`);
    }
    result._id = source._id;
  }

  for (const [field, rule] of Object.entries(fields)) {
    if (!Object.prototype.hasOwnProperty.call(source, field)) continue;
    const fieldLabel = `${label} ${field}`;
    let validation;
    if (rule === "date") {
      validation = sanitizeDate(source[field], fieldLabel);
    } else if (rule === "boolean") {
      validation =
        typeof source[field] === "boolean"
          ? { value: source[field] }
          : invalid(`${fieldLabel} must be a boolean.`);
    } else if (rule === "stringArray") {
      validation = sanitizeStringArray(source[field], fieldLabel);
    } else if (URL_FIELDS.has(field)) {
      validation = sanitizeUrl(source[field], fieldLabel, rule);
    } else if (field === "email") {
      validation = sanitizeEmail(source[field], fieldLabel, rule);
    } else {
      validation = sanitizeString(source[field], fieldLabel, rule);
    }
    if (validation.error) return validation;
    result[field] = validation.value;
  }
  return { value: result };
}

function sanitizeResumePayload(body, { creating = false } = {}) {
  if (!isPlainObject(body)) {
    return invalid("Request body must be a JSON object.");
  }
  const unknownField = Object.keys(body).find(
    (field) => !TOP_LEVEL_FIELDS.has(field),
  );
  if (unknownField) {
    return invalid(`${unknownField} cannot be set.`);
  }
  if (creating && (typeof body.title !== "string" || !body.title.trim())) {
    return invalid("Resume title is required.");
  }

  const result = {};
  for (const [field, maxLength] of Object.entries(TOP_LEVEL_STRINGS)) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const validation = sanitizeString(body[field], field, maxLength);
    if (validation.error) return validation;
    if (field === "title" && !validation.value) {
      return invalid("Resume title is required.");
    }
    result[field] = validation.value;
  }

  if (Object.prototype.hasOwnProperty.call(body, "personalInfo")) {
    if (!isPlainObject(body.personalInfo)) {
      return invalid("personalInfo must be an object.");
    }
    const validation = sanitizeFields(
      body.personalInfo,
      PERSONAL_INFO_FIELDS,
      "personalInfo",
    );
    if (validation.error) return validation;
    result.personalInfo = validation.value;
  }

  if (Object.prototype.hasOwnProperty.call(body, "skills")) {
    if (!isPlainObject(body.skills)) {
      return invalid("skills must be an object.");
    }
    const skillResult = {};
    for (const [field, value] of Object.entries(body.skills)) {
      if (!SKILL_FIELDS.has(field)) {
        return invalid("skills contains an unsupported field.");
      }
      const validation = sanitizeStringArray(value, `skills ${field}`);
      if (validation.error) return validation;
      skillResult[field] = validation.value;
    }
    result.skills = skillResult;
  }

  for (const [field, entryFields] of Object.entries(ENTRY_FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    if (!Array.isArray(body[field])) {
      return invalid(`${field} must be an array.`);
    }
    const entries = [];
    for (const entry of body[field]) {
      if (!isPlainObject(entry)) {
        return invalid(`${field} entries must be objects.`);
      }
      const validation = sanitizeFields(entry, entryFields, field, true);
      if (validation.error) return validation;
      entries.push(validation.value);
    }
    result[field] = entries;
  }
  return { value: result };
}

function serializeResume(resume) {
  const result = resume.toObject();
  delete result.owner;
  delete result.__v;
  return result;
}

function getResumePdfFilename(title) {
  const filename = String(title || "resume")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${filename || "resume"}.pdf`;
}

function logResumeError(operation, error) {
  console.error(`Resume ${operation} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code:
      typeof error?.code === "string" || Number.isInteger(error?.code)
        ? error.code
        : undefined,
  });
}

function respondWithError(response, operation, error) {
  if (error instanceof mongoose.Error.ValidationError) {
    return response.status(400).json({ message: "Resume data is invalid." });
  }
  logResumeError(operation, error);
  return response.status(500).json({
    message: `Unable to ${operation} resume. Please try again.`,
  });
}

async function createResume(request, response) {
  const validation = sanitizeResumePayload(request.body, { creating: true });
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }
  try {
    const resume = await Resume.create({
      ...validation.value,
      owner: request.user._id,
    });
    return response.status(201).json({ resume: serializeResume(resume) });
  } catch (error) {
    return respondWithError(response, "create", error);
  }
}

async function listResumes(request, response) {
  try {
    const resumes = await Resume.find({ owner: request.user._id })
      .sort({ updatedAt: -1 })
      .select("-owner");
    return response.status(200).json({ resumes: resumes.map(serializeResume) });
  } catch (error) {
    return respondWithError(response, "load", error);
  }
}

async function getResume(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "Resume ID is invalid." });
  }
  try {
    const resume = await Resume.findOne({
      _id: request.params.id,
      owner: request.user._id,
    }).select("-owner");
    if (!resume) {
      return response.status(404).json({ message: "Resume not found." });
    }
    return response.status(200).json({ resume: serializeResume(resume) });
  } catch (error) {
    return respondWithError(response, "load", error);
  }
}

async function downloadResumePdf(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "Resume ID is invalid." });
  }
  try {
    const resume = await Resume.findOne({
      _id: request.params.id,
      owner: request.user._id,
    }).select("-owner");
    if (!resume) {
      return response.status(404).json({ message: "Resume not found." });
    }

    const pdf = await generateResumePdf(resume);
    return response
      .status(200)
      .set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${getResumePdfFilename(resume.title)}"`,
        "Content-Length": String(pdf.length),
        "Cache-Control": "no-store",
      })
      .send(pdf);
  } catch (error) {
    if (error instanceof ResumePdfError) {
      if (error.status >= 500) {
        logResumeError("PDF generation", error);
      }
      return response.status(error.status).json({
        message:
          error.status === 500
            ? "Unable to generate resume PDF. Please try again."
            : error.message,
      });
    }
    logResumeError("PDF generation", error);
    return response.status(500).json({
      message: "Unable to generate resume PDF. Please try again.",
    });
  }
}

async function updateResume(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "Resume ID is invalid." });
  }
  const validation = sanitizeResumePayload(request.body);
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }
  if (Object.keys(validation.value).length === 0) {
    return response.status(400).json({ message: "No resume fields to update." });
  }

  try {
    const resume = await Resume.findOne({
      _id: request.params.id,
      owner: request.user._id,
    });
    if (!resume) {
      return response.status(404).json({ message: "Resume not found." });
    }
    for (const [field, value] of Object.entries(validation.value)) {
      if (field === "personalInfo" || field === "skills") {
        for (const [nestedField, nestedValue] of Object.entries(value)) {
          resume.set(`${field}.${nestedField}`, nestedValue);
        }
      } else {
        resume.set(field, value);
      }
    }
    await resume.save();
    return response.status(200).json({ resume: serializeResume(resume) });
  } catch (error) {
    return respondWithError(response, "update", error);
  }
}

async function deleteResume(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "Resume ID is invalid." });
  }
  try {
    const resume = await Resume.findOneAndDelete({
      _id: request.params.id,
      owner: request.user._id,
    });
    if (!resume) {
      return response.status(404).json({ message: "Resume not found." });
    }
    return response.status(200).json({ message: "Resume deleted." });
  } catch (error) {
    return respondWithError(response, "delete", error);
  }
}

module.exports = {
  createResume,
  downloadResumePdf,
  deleteResume,
  getResume,
  listResumes,
  updateResume,
};
