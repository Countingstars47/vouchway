const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^\S+@\S+\.\S+$/,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["job_seeker", "referrer", "admin"],
      default: "job_seeker",
      required: true,
    },
    city: {
      type: String,
      trim: true,
    },
    headline: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: function () {
        return this.role === "referrer";
      },
    },
    jobTitle: {
      type: String,
      trim: true,
      required: function () {
        return this.role === "referrer";
      },
    },
    team: {
      type: String,
      trim: true,
    },
    linkedinProfile: {
      type: String,
      trim: true,
      required: function () {
        return this.role === "referrer";
      },
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    verificationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: function () {
        return this.role === "referrer" ? "pending" : undefined;
      },
      required: function () {
        return this.role === "referrer";
      },
    },
    accountStatus: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      required: true,
    },
  },
  { timestamps: true },
);

userSchema.pre("validate", function () {
  if (
    this.role === "referrer" &&
    (this.isNew || this.isModified("role"))
  ) {
    this.verificationStatus = "pending";
  }
});

userSchema.index({ company: 1 });
userSchema.index({ role: 1, verificationStatus: 1, accountStatus: 1 });

userSchema.set("toJSON", {
  transform: (_document, serializedUser) => {
    delete serializedUser.passwordHash;
    delete serializedUser.email;
    delete serializedUser.phone;
    return serializedUser;
  },
});

module.exports =
  mongoose.models.User || mongoose.model("User", userSchema);
