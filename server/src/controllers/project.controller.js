const mongoose = require("mongoose");
const Project = require("../models/Project");
const User = require("../models/User");
const { computeTopLanguages } = require("../services/github.service");
const { publicVouches } = require("../features/showcase/vouch.controller");

const EDITABLE_FIELDS = [
  "title",
  "problem",
  "built",
  "technologies",
  "role",
  "liveUrl",
  "codeUrl",
];

function fail(response, status, message) {
  return response.status(status).json({ status: "error", message });
}

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function pickFields(body) {
  const data = {};
  for (const key of EDITABLE_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  if (typeof data.technologies === "string") {
    data.technologies = data.technologies.split(",");
  }
  if (Array.isArray(data.technologies)) {
    data.technologies = [
      ...new Set(data.technologies.map((t) => String(t).trim()).filter(Boolean)),
    ].slice(0, 20);
  }
  return data;
}

function validate(data) {
  if (data.liveUrl !== undefined && !isHttpUrl(data.liveUrl)) {
    return "Live project link must start with http:// or https://";
  }
  if (data.codeUrl !== undefined && !isHttpUrl(data.codeUrl)) {
    return "Code link must start with http:// or https://";
  }
  return null;
}

// Runs a handler and turns Mongoose validation / cast errors into 400s.
const handle = (fn) => async (request, response) => {
  try {
    await fn(request, response);
  } catch (error) {
    if (error.name === "ValidationError") {
      return fail(response, 400, Object.values(error.errors)[0].message);
    }
    if (error.name === "CastError") {
      return fail(response, 400, "Invalid id.");
    }
    console.error(error);
    return fail(response, 500, "Something went wrong.");
  }
};

const listMine = handle(async (request, response) => {
  const projects = await Project.find({ user: request.user._id }).sort({
    order: 1,
    createdAt: 1,
  });
  response.json({ status: "ok", projects, topLanguages: computeTopLanguages(projects) });
});

const create = handle(async (request, response) => {
  const data = pickFields(request.body);
  const problem = validate(data);
  if (problem) return fail(response, 400, problem);

  const last = await Project.findOne({ user: request.user._id })
    .sort({ order: -1 })
    .select("order");

  const project = await Project.create({
    ...data,
    user: request.user._id,
    order: last ? last.order + 1 : 0,
  });
  response.status(201).json({ status: "ok", project });
});

const update = handle(async (request, response) => {
  const data = pickFields(request.body);
  const problem = validate(data);
  if (problem) return fail(response, 400, problem);

  const project = await Project.findOneAndUpdate(
    { _id: request.params.id, user: request.user._id },
    data,
    { new: true, runValidators: true },
  );
  if (!project) return fail(response, 404, "Project not found.");
  response.json({ status: "ok", project });
});

const remove = handle(async (request, response) => {
  const project = await Project.findOneAndDelete({
    _id: request.params.id,
    user: request.user._id,
  });
  if (!project) return fail(response, 404, "Project not found.");
  response.json({ status: "ok" });
});

const setVisibility = handle(async (request, response) => {
  const changes = {};
  if (typeof request.body.isPublished === "boolean") {
    changes.isPublished = request.body.isPublished;
  }
  if (typeof request.body.isHidden === "boolean") {
    changes.isHidden = request.body.isHidden;
  }
  if (!Object.keys(changes).length) {
    return fail(response, 400, "Send isPublished and/or isHidden as true or false.");
  }

  const project = await Project.findOneAndUpdate(
    { _id: request.params.id, user: request.user._id },
    changes,
    { new: true },
  );
  if (!project) return fail(response, 404, "Project not found.");
  response.json({ status: "ok", project });
});

const reorder = handle(async (request, response) => {
  const { ids } = request.body;
  if (!Array.isArray(ids) || !ids.every((id) => mongoose.isValidObjectId(id))) {
    return fail(response, 400, "ids must be an array of project ids.");
  }

  const owned = await Project.countDocuments({
    _id: { $in: ids },
    user: request.user._id,
  });
  if (owned !== ids.length || new Set(ids).size !== ids.length) {
    return fail(response, 400, "ids must be unique projects that you own.");
  }

  await Project.bulkWrite(
    ids.map((id, index) => ({
      updateOne: {
        filter: { _id: id, user: request.user._id },
        update: { order: index },
      },
    })),
  );
  response.json({ status: "ok" });
});

// Public: no login. Only published, non-hidden projects are returned.
const publicShowcase = handle(async (request, response) => {
  const username = String(request.params.username).toLowerCase();
  const owner = await User.findOne({
    username,
    role: "job_seeker",
    accountStatus: "active",
  }).select("fullName username headline city");
  if (!owner) return fail(response, 404, "Showcase not found.");

  const projects = await Project.find({
    user: owner._id,
    isPublished: true,
    isHidden: false,
  })
    .sort({ order: 1, createdAt: 1 })
    .select("-user -isHidden -isPublished -__v");

  response.json({
    status: "ok",
    username: owner.username,
    fullName: owner.fullName,
    headline: owner.headline || "",
    projects,
    // "Top Languages" chart: counted from the imported projects visitors can see.
    topLanguages: computeTopLanguages(projects),
    vouches: await publicVouches(owner._id),
  });
});

module.exports = {
  listMine,
  create,
  update,
  remove,
  setVisibility,
  reorder,
  publicShowcase,
};
