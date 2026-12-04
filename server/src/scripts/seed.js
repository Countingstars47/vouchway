// Creates the first admin account and a starter company list.
// Safe to run more than once: existing companies and the admin are left as they are.
//
// Usage (from the repository root):  npm run seed
// Reads ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_USERNAME and ADMIN_FULL_NAME from server/.env.
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Company = require("../models/Company");
const User = require("../models/User");
const {
  PASSWORD_RULE_MESSAGE,
  escapeRegex,
  isValidPassword,
} = require("../utils/commonInput");

const STARTER_COMPANIES = [
  "Brain Station 23",
  "BJIT Limited",
  "Cefalo Bangladesh",
  "Enosis Solutions",
  "Kaz Software",
  "Samsung R&D Institute Bangladesh",
  "SELISE Digital Platforms",
  "Therap (BD) Ltd.",
];

async function seedCompanies(names = STARTER_COMPANIES) {
  let added = 0;
  for (const name of names) {
    const exists = await Company.exists({
      name: new RegExp(`^${escapeRegex(name)}$`, "i"),
    });
    if (!exists) {
      await Company.create({ name, isActive: true });
      added += 1;
    }
  }
  return added;
}

async function seedAdmin({ email, password, username, fullName }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Set ADMIN_EMAIL in server/.env first.");
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    if (existing.role !== "admin") {
      throw new Error(
        `${normalizedEmail} already belongs to a ${existing.role} account. Use a different ADMIN_EMAIL.`,
      );
    }
    return { created: false, username: existing.username };
  }

  if (!isValidPassword(password)) {
    throw new Error(`ADMIN_PASSWORD is not valid. ${PASSWORD_RULE_MESSAGE}`);
  }

  const admin = await User.create({
    fullName: String(fullName || "VouchWay Admin").trim(),
    username: String(username || "admin").trim().toLowerCase(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 12),
    role: "admin",
  });
  return { created: true, username: admin.username };
}

async function main() {
  await connectDB();

  const added = await seedCompanies();
  console.log(`Companies: ${added} added (${STARTER_COMPANIES.length} in the starter list).`);

  const admin = await seedAdmin({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    username: process.env.ADMIN_USERNAME,
    fullName: process.env.ADMIN_FULL_NAME,
  });
  console.log(
    admin.created
      ? `Admin @${admin.username} created. Sign in with ADMIN_EMAIL and ADMIN_PASSWORD.`
      : `Admin @${admin.username} already exists.`,
  );
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(`Seed failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { STARTER_COMPANIES, seedAdmin, seedCompanies };
