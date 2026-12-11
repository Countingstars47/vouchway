const Company = require("../../models/Company");
const User = require("../../models/User");
const Problem = require("./models/Problem");
const ProblemBookmark = require("./models/ProblemBookmark");
const ProblemTestFile = require("./models/ProblemTestFile");
const ProblemTestSet = require("./models/ProblemTestSet");
const CodeSubmission = require("../code-runner/models/CodeSubmission");
const { DIFFICULTIES, DIFFICULTY_RANK, LIMITS, SORTS, TEST_FILE_TTL_MS, TOPICS } = require("./constants");
const { checkTestFiles, describeTests, syncTestFiles } = require("./problemTests");
const { readTestFile, slugify, validateProblem } = require("./validation");

const OBJECT_ID = /^[\da-f]{24}$/i;
const RESERVED_SLUGS = new Set(["new", "meta", "facets", "mine", "saved", "solved", "submissions", "test-files"]);
const AUTHOR_FIELDS = "fullName username jobTitle verificationStatus";
const LIST_FIELDS =
  "title slug difficulty difficultyRank topics timeLimit samples hiddenTestCount company author bookmarkCount version testedVersion createdAt";

const fail = (response, status, message) => response.status(status).json({ message });

function serverError(response, action, error) {
  console.error(`Problem bank: ${action} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code: error?.code,
  });
  return fail(response, 500, "Something went wrong. Please try again.");
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const idOf = (value) => (value?._id ?? value)?.toString();

function formatAuthor(author) {
  if (!author) return null;
  return {
    _id: idOf(author),
    fullName: author.fullName,
    username: author.username,
    jobTitle: author.jobTitle || "",
    verified: author.verificationStatus === "approved",
  };
}

function formatSummary(problem, { bookmarked = false, solved = false } = {}) {
  return {
    _id: idOf(problem),
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    topics: problem.topics,
    timeLimit: problem.timeLimit,
    sampleCount: problem.samples?.length || 0,
    hiddenTestCount: problem.hiddenTestCount,
    company: problem.company ? { _id: idOf(problem.company), name: problem.company.name } : null,
    author: formatAuthor(problem.author),
    bookmarkCount: problem.bookmarkCount,
    bookmarked,
    solved,
    // The author's own solution passed every test of the current version.
    testedByAuthor: Boolean(problem.testedVersion) && problem.testedVersion === problem.version,
    createdAt: problem.createdAt,
  };
}

function formatDetail(problem, { bookmarked = false, solved = false, isOwner = false, hiddenTests = null } = {}) {
  const detail = {
    ...formatSummary(problem, { bookmarked, solved }),
    description: problem.description,
    samples: problem.samples.map((sample) => ({
      input: sample.input,
      output: sample.output,
      ...(sample.explanation ? { explanation: sample.explanation } : {}),
    })),
    version: problem.version,
    updatedAt: problem.updatedAt,
    isOwner,
  };
  // Hidden tests are only ever attached for the problem's own author.
  if (isOwner && hiddenTests) detail.hiddenTests = hiddenTests;
  return detail;
}

function findLive(filter) {
  return Problem.findOne({ ...filter, deletedAt: null })
    .populate("company", "name")
    .populate("author", AUTHOR_FIELDS)
    .lean();
}

async function uniqueSlug(title) {
  const base = slugify(title);
  for (let attempt = 1; attempt < 50; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!RESERVED_SLUGS.has(candidate) && !(await Problem.exists({ slug: candidate }))) {
      return candidate;
    }
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function isBookmarkedBy(user, problemId) {
  if (user.role !== "job_seeker") return false;
  return Boolean(await ProblemBookmark.exists({ user: user._id, problem: problemId }));
}

// Problems this job seeker has an Accepted submission for (Code Runner).
async function solvedIdsOf(user) {
  if (user.role !== "job_seeker") return [];
  const ids = await CodeSubmission.distinct("problem", { user: user._id, verdict: "accepted" });
  return ids.map((id) => id.toString());
}

// Problems by suspended referrers are hidden from browsing (direct links still work,
// so bookmarks and saved submissions keep opening).
async function hiddenAuthorIds() {
  const authors = await User.find({ role: "referrer", accountStatus: "suspended" }).select("_id").lean();
  return authors.map((author) => author._id);
}

// GET /api/problems/meta
function getMeta(_request, response) {
  return response.status(200).json({
    difficulties: DIFFICULTIES,
    topics: TOPICS,
    sorts: Object.keys(SORTS),
    limits: LIMITS,
  });
}

// GET /api/problems/facets: counts for the filter sidebar (all live problems).
async function getFacets(request, response) {
  try {
    const user = request.user;
    const hiddenAuthors = await hiddenAuthorIds();
    const [problems, saved, solvedIds] = await Promise.all([
      Problem.find({ deletedAt: null, author: { $nin: hiddenAuthors } })
        .select("difficulty topics company author")
        .populate("company", "name")
        .lean(),
      user.role === "job_seeker" ? ProblemBookmark.countDocuments({ user: user._id }) : null,
      solvedIdsOf(user),
    ]);
    const solvedSet = new Set(solvedIds);

    const difficulties = Object.fromEntries(DIFFICULTIES.map((value) => [value, 0]));
    const topics = Object.fromEntries(TOPICS.map((value) => [value, 0]));
    const companies = new Map();
    let mine = 0;
    for (const problem of problems) {
      difficulties[problem.difficulty] += 1;
      for (const topic of problem.topics) if (topic in topics) topics[topic] += 1;
      if (problem.company) {
        const key = idOf(problem.company);
        const entry = companies.get(key) || { _id: key, name: problem.company.name, count: 0 };
        entry.count += 1;
        companies.set(key, entry);
      }
      if (idOf(problem.author) === user._id) mine += 1;
    }
    const solved = problems.filter((problem) => solvedSet.has(idOf(problem))).length;

    return response.status(200).json({
      total: problems.length,
      difficulties,
      topics,
      companies: [...companies.values()].sort((left, right) => right.count - left.count || left.name.localeCompare(right.name)),
      ...(saved !== null ? { saved, solved } : {}),
      ...(user.role === "referrer" ? { mine } : {}),
    });
  } catch (error) {
    return serverError(response, "facets", error);
  }
}

// GET /api/problems?search=&difficulty=Easy,Medium&topic=&company=&saved=true&mine=true&sort=&page=&limit=
async function listProblems(request, response) {
  const { search, difficulty, topic, company, saved, solved, mine, sort = "newest" } = request.query;
  const user = request.user;

  if (search !== undefined && (typeof search !== "string" || search.length > 100)) {
    return fail(response, 400, "Search must be 100 characters or fewer.");
  }
  const difficulties =
    typeof difficulty === "string" && difficulty ? difficulty.split(",") : [];
  if (difficulties.some((value) => !DIFFICULTIES.includes(value))) {
    return fail(response, 400, "Difficulty must be Easy, Medium or Hard.");
  }
  if (topic !== undefined && !TOPICS.includes(topic)) {
    return fail(response, 400, "Unknown topic.");
  }
  if (company !== undefined && (typeof company !== "string" || !OBJECT_ID.test(company))) {
    return fail(response, 400, "Invalid company id.");
  }
  if (typeof sort !== "string" || !SORTS[sort]) {
    return fail(response, 400, `Sort must be one of: ${Object.keys(SORTS).join(", ")}.`);
  }
  const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
  const limit = Math.min(
    LIMITS.pageSizeMax,
    Math.max(1, Number.parseInt(request.query.limit, 10) || 12),
  );

  try {
    const filter = { deletedAt: null, author: { $nin: await hiddenAuthorIds() } };
    if (search && search.trim()) {
      filter.title = new RegExp(escapeRegex(search.trim()), "i");
    }
    if (difficulties.length) filter.difficulty = { $in: difficulties };
    if (topic) filter.topics = topic;
    if (company) filter.company = company;
    if (mine === "true") {
      if (user.role !== "referrer") return fail(response, 403, "Only referrers have their own problems.");
      filter.author = user._id;
    }

    let savedIds = [];
    if (user.role === "job_seeker") {
      const bookmarks = await ProblemBookmark.find({ user: user._id }).select("problem").lean();
      savedIds = bookmarks.map((bookmark) => bookmark.problem.toString());
    }
    if (saved === "true") {
      if (user.role !== "job_seeker") return fail(response, 403, "Only job seekers can save problems.");
      filter._id = { $in: savedIds };
    }
    const solvedIds = await solvedIdsOf(user);
    if (solved === "true") {
      if (user.role !== "job_seeker") return fail(response, 403, "Only job seekers solve problems.");
      filter._id = saved === "true" ? { $in: savedIds.filter((id) => solvedIds.includes(id)) } : { $in: solvedIds };
    }

    const [total, problems] = await Promise.all([
      Problem.countDocuments(filter),
      Problem.find(filter)
        .select(LIST_FIELDS)
        .populate("company", "name")
        .populate("author", AUTHOR_FIELDS)
        .sort(SORTS[sort])
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const savedSet = new Set(savedIds);
    const solvedSet = new Set(solvedIds);
    return response.status(200).json({
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      problems: problems.map((problem) =>
        formatSummary(problem, { bookmarked: savedSet.has(idOf(problem)), solved: solvedSet.has(idOf(problem)) }),
      ),
    });
  } catch (error) {
    return serverError(response, "list", error);
  }
}

// GET /api/problems/:slug
async function getProblem(request, response) {
  const slug = String(request.params.slug || "").toLowerCase();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return fail(response, 404, "Problem not found.");

  try {
    const problem = await findLive({ slug });
    if (!problem) return fail(response, 404, "Problem not found.");

    const isOwner = idOf(problem.author) === request.user._id;
    const [bookmarked, solvedIds, testSet] = await Promise.all([
      isBookmarkedBy(request.user, problem._id),
      solvedIdsOf(request.user),
      isOwner ? ProblemTestSet.findOne({ problem: problem._id }).lean() : null,
    ]);
    const hiddenTests = isOwner ? await describeTests(testSet) : null;
    const solved = solvedIds.includes(idOf(problem));
    return response
      .status(200)
      .json({ problem: formatDetail(problem, { bookmarked, solved, isOwner, hiddenTests }) });
  } catch (error) {
    return serverError(response, "detail", error);
  }
}

async function authorCompany(userId) {
  const author = await User.findById(userId).select("company").lean();
  if (!author?.company) return null;
  const active = await Company.exists({ _id: author.company, isActive: true });
  return active ? author.company : null;
}

// POST /api/problems (approved referrers)
async function createProblem(request, response) {
  const validation = validateProblem(request.body);
  if (validation.error) return fail(response, 400, validation.error);
  const { hiddenTests, ...fields } = validation.value;

  try {
    const company = await authorCompany(request.user._id);
    if (!company) {
      return fail(response, 403, "Your company is not active on VouchWay. Contact an admin.");
    }
    const fileProblem = await checkTestFiles(request.user._id, null, hiddenTests);
    if (fileProblem) return fail(response, 400, fileProblem);

    const problem = await Problem.create({
      ...fields,
      slug: await uniqueSlug(fields.title),
      difficultyRank: DIFFICULTY_RANK[fields.difficulty],
      hiddenTestCount: hiddenTests.length,
      company,
      author: request.user._id,
      version: 1,
    });
    let testSet;
    try {
      testSet = await ProblemTestSet.create({ problem: problem._id, version: 1, tests: hiddenTests });
    } catch (error) {
      await problem.deleteOne(); // never leave a problem without its hidden tests
      throw error;
    }
    await syncTestFiles(request.user._id, problem._id, hiddenTests);

    const saved = await findLive({ _id: problem._id });
    return response.status(201).json({
      message: "Problem published.",
      problem: formatDetail(saved, { isOwner: true, hiddenTests: await describeTests(testSet.toObject()) }),
    });
  } catch (error) {
    if (error?.name === "ValidationError") return fail(response, 400, "Problem data is invalid.");
    return serverError(response, "create", error);
  }
}

async function loadOwnProblem(request, response) {
  if (!OBJECT_ID.test(request.params.id)) {
    fail(response, 400, "Invalid problem id.");
    return null;
  }
  const problem = await Problem.findOne({ _id: request.params.id, deletedAt: null });
  if (!problem) {
    fail(response, 404, "Problem not found.");
    return null;
  }
  if (problem.author.toString() !== request.user._id) {
    fail(response, 403, "You can only change problems you added.");
    return null;
  }
  return problem;
}

// PUT /api/problems/:id (author only; sends the full form)
async function updateProblem(request, response) {
  const validation = validateProblem(request.body);
  if (validation.error) return fail(response, 400, validation.error);
  const { hiddenTests, ...fields } = validation.value;

  try {
    const problem = await loadOwnProblem(request, response);
    if (!problem) return undefined;
    const fileProblem = await checkTestFiles(request.user._id, problem._id, hiddenTests);
    if (fileProblem) return fail(response, 400, fileProblem);

    problem.set({
      ...fields,
      difficultyRank: DIFFICULTY_RANK[fields.difficulty],
      hiddenTestCount: hiddenTests.length,
      version: problem.version + 1,
    });
    await problem.save();

    let testSet = await ProblemTestSet.findOne({ problem: problem._id });
    if (!testSet) testSet = new ProblemTestSet({ problem: problem._id });
    testSet.set({ version: problem.version, tests: hiddenTests });
    await testSet.save();
    await syncTestFiles(request.user._id, problem._id, hiddenTests);

    const saved = await findLive({ _id: problem._id });
    return response.status(200).json({
      message: "Problem updated.",
      problem: formatDetail(saved, { isOwner: true, hiddenTests: await describeTests(testSet.toObject()) }),
    });
  } catch (error) {
    if (error?.name === "ValidationError") return fail(response, 400, "Problem data is invalid.");
    return serverError(response, "update", error);
  }
}

// DELETE /api/problems/:id (author only). Soft delete; bookmarks are removed.
async function deleteProblem(request, response) {
  try {
    const problem = await loadOwnProblem(request, response);
    if (!problem) return undefined;

    problem.deletedAt = new Date();
    await problem.save();
    await ProblemBookmark.deleteMany({ problem: problem._id });

    return response.status(200).json({ message: "Problem deleted." });
  } catch (error) {
    return serverError(response, "delete", error);
  }
}

// POST /api/problems/test-files (approved referrers). Body: the text itself (text/plain, ≤ 1 MB).
// Used for hidden tests too big to type; the problem form then points to the file's id.
async function uploadTestFile(request, response) {
  const check = readTestFile(request.body);
  if (check.error) return fail(response, 400, check.error);
  try {
    const { text, bytes, lines, preview } = check.value;
    const file = await ProblemTestFile.create({
      owner: request.user._id,
      text,
      bytes,
      lines,
      preview,
      expiresAt: new Date(Date.now() + TEST_FILE_TTL_MS), // cleared once a saved problem uses it
    });
    return response.status(201).json({ file: { _id: idOf(file), bytes, lines, preview } });
  } catch (error) {
    return serverError(response, "test file upload", error);
  }
}

// GET /api/problems/test-files/:id (the file's owner): the full text, to check or download.
async function downloadTestFile(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "File not found.");
  try {
    const file = await ProblemTestFile.findOne({ _id: request.params.id, owner: request.user._id }).select("+text").lean();
    if (!file) return fail(response, 404, "File not found.");
    response.set({
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="test-${idOf(file).slice(-6)}.txt"`,
      "Cache-Control": "private, no-store",
    });
    return response.status(200).send(file.text);
  } catch (error) {
    return serverError(response, "test file download", error);
  }
}

async function findLiveById(id) {
  if (!OBJECT_ID.test(id)) return null;
  return Problem.findOne({ _id: id, deletedAt: null }).select("_id").lean();
}

// POST /api/problems/:id/bookmark (job seekers)
async function addBookmark(request, response) {
  try {
    const problem = await findLiveById(request.params.id);
    if (!problem) return fail(response, 404, "Problem not found.");

    const query = { user: request.user._id, problem: problem._id };
    if (await ProblemBookmark.exists(query)) {
      return response.status(200).json({ message: "Already saved.", bookmarked: true });
    }
    try {
      await ProblemBookmark.create(query);
    } catch (error) {
      if (error?.code === 11000) {
        return response.status(200).json({ message: "Already saved.", bookmarked: true });
      }
      throw error;
    }
    await Problem.updateOne({ _id: problem._id }, { $inc: { bookmarkCount: 1 } });
    return response.status(201).json({ message: "Problem saved.", bookmarked: true });
  } catch (error) {
    return serverError(response, "bookmark", error);
  }
}

// DELETE /api/problems/:id/bookmark (job seekers)
async function removeBookmark(request, response) {
  try {
    const problem = await findLiveById(request.params.id);
    if (!problem) return fail(response, 404, "Problem not found.");

    const removed = await ProblemBookmark.findOneAndDelete({
      user: request.user._id,
      problem: problem._id,
    });
    if (removed) {
      await Problem.updateOne(
        { _id: problem._id, bookmarkCount: { $gt: 0 } },
        { $inc: { bookmarkCount: -1 } },
      );
    }
    return response.status(200).json({ message: "Removed from saved.", bookmarked: false });
  } catch (error) {
    return serverError(response, "remove bookmark", error);
  }
}

module.exports = {
  addBookmark,
  createProblem,
  deleteProblem,
  downloadTestFile,
  getFacets,
  getMeta,
  getProblem,
  listProblems,
  removeBookmark,
  updateProblem,
  uploadTestFile,
};
