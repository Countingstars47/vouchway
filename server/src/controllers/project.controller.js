const mongoose = require("mongoose");
const Project = require("../models/Project");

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
  const projects = await Project.find({ username: request.user.username }).sort({
    order: 1,
    createdAt: 1,
  });
  response.json({ status: "ok", projects });
});

const create = handle(async (request, response) => {
  const data = pickFields(request.body);
  const problem = validate(data);
  if (problem) return fail(response, 400, problem);

  const last = await Project.findOne({ username: request.user.username })
    .sort({ order: -1 })
    .select("order");

  const project = await Project.create({
    ...data,
    username: request.user.username,
    order: last ? last.order + 1 : 0,
  });
  response.status(201).json({ status: "ok", project });
});

const update = handle(async (request, response) => {
  const data = pickFields(request.body);
  const problem = validate(data);
  if (problem) return fail(response, 400, problem);

  const project = await Project.findOneAndUpdate(
    { _id: request.params.id, username: request.user.username },
    data,
    { new: true, runValidators: true },
  );
  if (!project) return fail(response, 404, "Project not found.");
  response.json({ status: "ok", project });
});

const remove = handle(async (request, response) => {
  const project = await Project.findOneAndDelete({
    _id: request.params.id,
    username: request.user.username,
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
    { _id: request.params.id, username: request.user.username },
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
    username: request.user.username,
  });
  if (owned !== ids.length || new Set(ids).size !== ids.length) {
    return fail(response, 400, "ids must be unique projects that you own.");
  }

  await Project.bulkWrite(
    ids.map((id, index) => ({
      updateOne: {
        filter: { _id: id, username: request.user.username },
        update: { order: index },
      },
    })),
  );
  response.json({ status: "ok" });
});

// Public: no login. Only published, non-hidden projects are returned.
const publicShowcase = handle(async (request, response) => {
  const username = String(request.params.username).toLowerCase();
  const projects = await Project.find({
    username,
    isPublished: true,
    isHidden: false,
  })
    .sort({ order: 1, createdAt: 1 })
    .select("-isHidden -isPublished -__v");

  // Until the User model exists, a showcase "exists" if the name was ever used.
  if (!projects.length && !(await Project.exists({ username }))) {
    return fail(response, 404, "Showcase not found.");
  }
  response.json({ status: "ok", username, projects });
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
