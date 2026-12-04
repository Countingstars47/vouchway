// Adds 8 demo problems to the Coding Problem Bank, written by one approved referrer.
// Safe to run again: problems this referrer already has (same title) are skipped.
//
// Usage (from the repository root):
//   npm run seed:problems -- referrer@example.com
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../../.env") });

const mongoose = require("mongoose");
const connectDB = require("../../config/db");
const Company = require("../../models/Company");
const User = require("../../models/User");
const { DIFFICULTY_RANK } = require("./constants");
const demoProblems = require("./demoProblems");
const Problem = require("./models/Problem");
const ProblemTestSet = require("./models/ProblemTestSet");
const { slugify, validateProblem } = require("./validation");

async function uniqueSlug(title) {
  const base = slugify(title);
  for (let attempt = 1; ; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!(await Problem.exists({ slug: candidate }))) return candidate;
  }
}

async function seedProblems(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Give a referrer's email: npm run seed:problems -- referrer@example.com");
  }

  const author = await User.findOne({ email: normalizedEmail }).lean();
  if (!author || author.role !== "referrer") {
    throw new Error(`${normalizedEmail} is not a referrer account.`);
  }
  if (author.verificationStatus !== "approved") {
    throw new Error(`${normalizedEmail} is not approved yet. Approve them in the admin panel first.`);
  }
  if (!(await Company.exists({ _id: author.company, isActive: true }))) {
    throw new Error("This referrer's company is inactive.");
  }

  let added = 0;
  for (const demo of demoProblems) {
    const validation = validateProblem(demo);
    if (validation.error) throw new Error(`${demo.title}: ${validation.error}`);
    const { hiddenTests, ...fields } = validation.value;

    const exists = await Problem.exists({ author: author._id, title: fields.title, deletedAt: null });
    if (exists) continue;

    const problem = await Problem.create({
      ...fields,
      slug: await uniqueSlug(fields.title),
      difficultyRank: DIFFICULTY_RANK[fields.difficulty],
      hiddenTestCount: hiddenTests.length,
      company: author.company,
      author: author._id,
      version: 1,
    });
    await ProblemTestSet.create({ problem: problem._id, version: 1, tests: hiddenTests });
    added += 1;
  }
  return { added, total: demoProblems.length, username: author.username };
}

if (require.main === module) {
  connectDB()
    .then(() => seedProblems(process.argv[2]))
    .then(({ added, total, username }) => {
      console.log(`Problems: ${added} added for @${username} (${total} in the demo set).`);
    })
    .catch((error) => {
      console.error(`Seed failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { seedProblems };
