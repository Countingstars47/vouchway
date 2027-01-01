// Thin wrapper around the public GitHub REST API (Node's built-in fetch, no extra packages).
// Set GITHUB_TOKEN in server/.env (optional) to raise the rate limit from 60 to 5000 requests/hour.
const API = "https://api.github.com";
const USERNAME_PATTERN = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
const EXCERPT_LENGTH = 500;

class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "GitHubError";
    this.status = status;
  }
}

function isValidUsername(value) {
  return typeof value === "string" && USERNAME_PATTERN.test(value);
}

async function githubRequest(path, { raw = false } = {}) {
  const headers = {
    "User-Agent": "VouchWay",
    "X-GitHub-Api-Version": "2022-11-28",
    Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  let response;
  try {
    response = await fetch(`${API}${path}`, { headers, signal: AbortSignal.timeout(10000) });
  } catch {
    throw new GitHubError(502, "Could not reach GitHub. Try again in a moment.");
  }

  if (response.status === 404) throw new GitHubError(404, "Not found on GitHub.");
  if (response.status === 403 || response.status === 429) {
    throw new GitHubError(429, "GitHub rate limit reached. Try again later.");
  }
  if (!response.ok) throw new GitHubError(502, "GitHub returned an error. Try again later.");
  return raw ? response.text() : response.json();
}

function shapeRepo(repo) {
  const homepage = typeof repo.homepage === "string" ? repo.homepage.trim() : "";
  return {
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    description: repo.description || "",
    language: repo.language || "",
    stars: repo.stargazers_count || 0,
    pushedAt: repo.pushed_at || repo.updated_at || null,
    url: repo.html_url,
    homepage: /^https?:\/\//i.test(homepage) ? homepage : "",
    topics: Array.isArray(repo.topics) ? repo.topics : [],
  };
}

// A user's public, non-fork repositories, most recently pushed first.
async function fetchPublicRepos(username) {
  if (!isValidUsername(username)) throw new GitHubError(400, "Enter a valid GitHub username.");
  try {
    // GitHub sends at most 100 per page; read up to 3 pages.
    const repos = [];
    for (let page = 1; page <= 3; page += 1) {
      const batch = await githubRequest(
        `/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&type=owner&page=${page}`,
      );
      repos.push(...batch);
      if (batch.length < 100) break;
    }
    return repos.filter((repo) => !repo.fork).map(shapeRepo);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) {
      throw new GitHubError(404, "GitHub user not found.");
    }
    throw error;
  }
}

// Plain-text start of a README: no images, badges, HTML, code blocks or heading marks.
function makeExcerpt(markdown, title = "") {
  let inCode = false;
  const lines = [];
  for (const rawLine of String(markdown).replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("```") || line.startsWith("~~~")) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !line) continue;
    if (/^(\[?!\[|<img|<a |<p |<\/|<br|<div|\|)/i.test(line)) continue; // badges, html, tables
    if (/^[-=_*]{3,}$/.test(line)) continue;
    const text = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/^#{1,6}\s*/, "")
      .replace(/^[-*+]\s+/, "")
      // "_" only marks italics when it wraps text; inside MONGODB_URI or a link it stays.
      .replace(/(?<![\w/`])(_{1,3})(?=\S)(.+?)(?<=\S)\1(?![\w/`])/g, "$2")
      .replace(/[*`]/g, "")
      .trim();
    if (!text || text.toLowerCase() === String(title).toLowerCase()) continue;
    lines.push(text);
    if (lines.join(" ").length > EXCERPT_LENGTH + 100) break;
  }

  const joined = lines.join(" ");
  if (joined.length <= EXCERPT_LENGTH) return joined;
  const cut = joined.slice(0, EXCERPT_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 200 ? cut.lastIndexOf(" ") : EXCERPT_LENGTH)}…`;
}

async function fetchReadmeExcerpt(fullName, title) {
  try {
    return makeExcerpt(await githubRequest(`/repos/${fullName}/readme`, { raw: true }), title);
  } catch (error) {
    if (error instanceof GitHubError && (error.status === 404 || error.status === 502)) return "";
    throw error;
  }
}

// [{ language, count, percent }] from projects that were imported from GitHub.
function computeTopLanguages(projects) {
  const counts = new Map();
  for (const project of projects) {
    const language = project.github?.language;
    if (language) counts.set(language, (counts.get(language) || 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  return [...counts.entries()]
    .map(([language, count]) => ({ language, count, percent: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

module.exports = {
  GitHubError,
  isValidUsername,
  fetchPublicRepos,
  fetchReadmeExcerpt,
  computeTopLanguages,
  makeExcerpt,
};
