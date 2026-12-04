const mongoose = require("mongoose");

const personalInfoSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, maxlength: 120, default: "" },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    phone: { type: String, trim: true, maxlength: 32, default: "" },
    location: { type: String, trim: true, maxlength: 160, default: "" },
    linkedin: { type: String, trim: true, maxlength: 2048, default: "" },
    portfolio: { type: String, trim: true, maxlength: 2048, default: "" },
    github: { type: String, trim: true, maxlength: 2048, default: "" },
  },
  { _id: false },
);

const educationSchema = new mongoose.Schema({
  institution: { type: String, trim: true, maxlength: 200, default: "" },
  degree: { type: String, trim: true, maxlength: 160, default: "" },
  fieldOfStudy: { type: String, trim: true, maxlength: 160, default: "" },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  currentlyStudying: { type: Boolean, default: false },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
});

const workExperienceSchema = new mongoose.Schema({
  company: { type: String, trim: true, maxlength: 200, default: "" },
  jobTitle: { type: String, trim: true, maxlength: 160, default: "" },
  employmentType: { type: String, trim: true, maxlength: 80, default: "" },
  location: { type: String, trim: true, maxlength: 160, default: "" },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  currentlyWorking: { type: Boolean, default: false },
  responsibilities: { type: String, trim: true, maxlength: 5000, default: "" },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
});

const projectSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 160, default: "" },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
  technologies: { type: [String], default: [] },
  projectUrl: { type: String, trim: true, maxlength: 2048, default: "" },
  githubUrl: { type: String, trim: true, maxlength: 2048, default: "" },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
});

const achievementSchema = new mongoose.Schema({
  title: { type: String, trim: true, maxlength: 200, default: "" },
  issuer: { type: String, trim: true, maxlength: 200, default: "" },
  date: { type: Date, default: null },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
  credentialUrl: { type: String, trim: true, maxlength: 2048, default: "" },
});

const resumeSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    personalInfo: {
      type: personalInfoSchema,
      default: () => ({}),
    },
    summary: { type: String, trim: true, maxlength: 5000, default: "" },
    education: { type: [educationSchema], default: [] },
    workExperience: { type: [workExperienceSchema], default: [] },
    projects: { type: [projectSchema], default: [] },
    skills: {
      languages: { type: [String], default: [] },
      frameworks: { type: [String], default: [] },
      tools: { type: [String], default: [] },
    },
    achievements: { type: [achievementSchema], default: [] },
  },
  { timestamps: true },
);

resumeSchema.index({ owner: 1, updatedAt: -1 });

module.exports =
  mongoose.models.Resume || mongoose.model("Resume", resumeSchema);
