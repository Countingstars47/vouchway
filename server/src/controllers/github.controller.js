const Project = require("../models/Project");
const {
  GitHubError,
  fetchPublicRepos,
  fetchReadmeExcerpt,
} = require("../services/github.service");

const MAX_IMPORT = 20;

function fail(response, status, message) {
  return response.status(status).json({ status: "error", message });
}

const handle = (fn) => async (request, response) => {
  try {
    await fn(request, response);
  } catch (error) {
    if (error instanceof GitHubError) return fail(response, error.status, error.message);
    if (error.name === "ValidationError") {
      return fail(response, 400, Object.values(error.errors)[0].message);
    }
    console.error(error);
    return fail(response, 500, "Something went wrong.");
  }
};

// GET /api/github/:username/repos - public repos, flagged if already in the showcase.
const listRepos = handle(async (request, response) => {
  const repos = await fetchPublicRepos(request.params.username);
  const added = new Set(
    (
      await Project.find({ user: request.user._id, "github.repo": { $exists: true } }).select(
        "github.repo",
      )
    ).map((project) => project.github.repo.toLowerCase()),
  );
  response.json({
    status: "ok",
    repos: repos.map((repo) => ({ ...repo, alreadyAdded: added.has(repo.fullName.toLowerCase()) })),
  });
});

// POST /api/github/import { username, repos: ["repo-name", ...] }
const importRepos = handle(async (request, response) => {
  const { username, repos: names } = request.body || {};
  if (
    !Array.isArray(names) ||
    names.length === 0 ||
    names.length > MAX_IMPORT ||
    !names.every((name) => typeof name === "string")
  ) {
    return fail(response, 400, `Choose between 1 and ${MAX_IMPORT} repositories.`);
  }

  // Always re-read repo data from GitHub so the client cannot forge stars or links.
  const available = await fetchPublicRepos(username);
  const wanted = available.filter((repo) => names.includes(repo.name));
  if (!wanted.length) return fail(response, 404, "None of those repositories were found.");

  const existing = new Set(
    (
      await Project.find({ user: request.user._id, "github.repo": { $exists: true } }).select(
        "github.repo",
      )
    ).map((project) => project.github.repo.toLowerCase()),
  );
  const fresh = wanted.filter((repo) => !existing.has(repo.fullName.toLowerCase()));

  const last = await Project.findOne({ user: request.user._id }).sort({ order: -1 }).select("order");
  let order = last ? last.order + 1 : 0;

  const created = [];
  for (const repo of fresh) {
    const excerpt = await fetchReadmeExcerpt(repo.fullName, repo.name);
    const technologies = [...new Set([repo.language, ...repo.topics].filter(Boolean))].slice(0, 6);
    created.push(
      await Project.create({
        user: request.user._id,
        title: repo.name.slice(0, 120),
        problem:
          repo.description.slice(0, 1000) ||
          "Imported from GitHub. Edit this to describe the problem it solves.",
        built: excerpt || repo.description || "Imported from GitHub. Edit this to describe what you built.",
        technologies,
        role: "solo",
        liveUrl: repo.homepage,
        codeUrl: repo.url,
        order: order++,
        isPublished: true,
        source: "github",
        github: {
          repo: repo.fullName,
          stars: repo.stars,
          language: repo.language,
          pushedAt: repo.pushedAt,
          syncedAt: new Date(),
        },
      }),
    );
  }

  response.status(201).json({
    status: "ok",
    imported: created.length,
    skipped: wanted.length - created.length,
    projects: created,
  });
});

// POST /api/github/refresh - updates stars, language and last-updated date only.
// Text the seeker edited (title, descriptions, links) is never overwritten.
const refresh = handle(async (request, response) => {
  const projects = await Project.find({
    user: request.user._id,
    "github.repo": { $exists: true },
  });
  if (!projects.length) return fail(response, 404, "No imported GitHub projects to refresh.");

  const owners = [...new Set(projects.map((project) => project.github.repo.split("/")[0]))];
  const latest = new Map();
  for (const owner of owners) {
    let repos;
    try {
      repos = await fetchPublicRepos(owner);
    } catch (error) {
      // A renamed or deleted account must not stop the others; its projects count as missing.
      if (error instanceof GitHubError && error.status === 404) continue;
      throw error;
    }
    for (const repo of repos) latest.set(repo.fullName.toLowerCase(), repo);
  }

  let updated = 0;
  let missing = 0;
  for (const project of projects) {
    const repo = latest.get(project.github.repo.toLowerCase());
    if (!repo) {
      missing += 1;
      continue;
    }
    project.github.stars = repo.stars;
    project.github.language = repo.language;
    project.github.pushedAt = repo.pushedAt;
    project.github.syncedAt = new Date();
    await project.save();
    updated += 1;
  }
  response.json({ status: "ok", updated, missing });
});

module.exports = { listRepos, importRepos, refresh };
