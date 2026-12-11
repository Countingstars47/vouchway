const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Resume = require("../../models/Resume");
const FitCheckReport = require("./models/FitCheckReport");
const FitCheckUsage = require("./models/FitCheckUsage");
const {
  cleanResumeForAnalysis,
  jobDescriptionHash,
  resumeContentHash,
  validateCreateInput,
} = require("./validation");
const {
  analyzeResumeFit,
  assertGeminiConfigured,
  GeminiFitCheckError,
} = require("./services/geminiFitCheck.service");
const {
  DailyUsageLimitError,
  reserveDailyUsage,
} = require("./services/dailyUsage.service");

const PROCESSING_STALE_AFTER_MS = 5 * 60 * 1000;
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,60}$/;
let fitCheckIndexesReady;

function ensureFitCheckIndexes() {
  if (!fitCheckIndexesReady) {
    fitCheckIndexesReady = Promise.all([
      FitCheckReport.createIndexes(),
      FitCheckUsage.createIndexes(),
    ]);
  }
  return fitCheckIndexesReady;
}

function reportFingerprint(owner, resume, resumeHash, descriptionHash) {
  return {
    owner,
    resume,
    resumeContentHash: resumeHash,
    jobDescriptionHash: descriptionHash,
  };
}

function formatReport(report) {
  return {
    _id: report._id.toString(),
    status: report.status,
    resumeTitle: report.resumeTitle,
    jobDescription: report.jobDescription,
    scores: report.scores,
    strengths: report.strengths,
    skillGaps: report.skillGaps,
    weaknesses: report.weaknesses,
    missingKeywords: report.missingKeywords,
    hasShareLink: Boolean(report.shareTokenHash || report.shareCreatedAt),
    createdAt: report.createdAt,
  };
}

function formatSharedReport(report) {
  return {
    scores: report.scores,
    strengths: report.strengths,
    skillGaps: report.skillGaps,
    weaknesses: report.weaknesses,
    missingKeywords: report.missingKeywords,
    createdAt: report.createdAt,
  };
}

function logFitCheckError(operation, error) {
  console.error(`AI Fit Check ${operation} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code:
      typeof error?.code === "string" || Number.isInteger(error?.code)
        ? error.code
        : undefined,
  });
}

function respondError(response, operation, error) {
  if (error instanceof GeminiFitCheckError || error instanceof DailyUsageLimitError) {
    if (error.status >= 500) logFitCheckError(operation, error);
    return response.status(error.status).json({ message: error.message });
  }
  logFitCheckError(operation, error);
  return response.status(500).json({
    message: "Unable to complete AI Fit Check. Please try again.",
  });
}

async function findReportByFingerprint(fingerprint) {
  return FitCheckReport.findOne(fingerprint);
}

async function createReservation(fingerprint, resume, jobDescription) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const report = await FitCheckReport.create({
        ...fingerprint,
        resumeTitle: resume.title,
        jobDescription,
        status: "processing",
        processingStartedAt: new Date(),
      });
      return { report, created: true };
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      const existing = await findReportByFingerprint(fingerprint);
      if (!existing) throw error;
      if (existing.status === "completed") {
        return { report: existing, reused: true };
      }

      const staleAt = new Date(Date.now() - PROCESSING_STALE_AFTER_MS);
      if (existing.processingStartedAt < staleAt) {
        await FitCheckReport.deleteOne({
          _id: existing._id,
          status: "processing",
          processingStartedAt: existing.processingStartedAt,
        });
        continue;
      }
      return { report: existing, inProgress: true };
    }
  }
  throw new Error("Unable to reserve a Fit Check report.");
}

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

async function releaseReservation(report, originalError) {
  try {
    await report.deleteOne();
  } catch (cleanupError) {
    logFitCheckError("reservation cleanup", cleanupError);
  }
  if (originalError) logFitCheckError("analysis", originalError);
}

async function listReports(request, response) {
  try {
    const reports = await FitCheckReport.find({ owner: request.user._id })
      .select("status resumeTitle scores createdAt")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return response.status(200).json({
      reports: reports.map((report) => ({
        _id: report._id.toString(),
        status: report.status,
        resumeTitle: report.resumeTitle,
        scores: report.status === "completed" ? report.scores : null,
        createdAt: report.createdAt,
      })),
    });
  } catch (error) {
    return respondError(response, "history", error);
  }
}

async function listResumes(request, response) {
  try {
    const resumes = await Resume.find({ owner: request.user._id })
      .select("title updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    return response.status(200).json({
      resumes: resumes.map((resume) => ({
        _id: resume._id.toString(),
        title: resume.title,
        updatedAt: resume.updatedAt,
      })),
    });
  } catch (error) {
    return respondError(response, "resume list", error);
  }
}

async function getReport(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(404).json({ message: "Fit Check report not found." });
  }
  try {
    const report = await FitCheckReport.findOne({
      _id: request.params.id,
      owner: request.user._id,
    }).select("+shareTokenHash");
    if (!report) {
      return response.status(404).json({ message: "Fit Check report not found." });
    }
    if (report.status !== "completed") {
      return response.status(202).json({ report: { _id: report._id.toString(), status: "processing" } });
    }
    return response.status(200).json({ report: formatReport(report) });
  } catch (error) {
    return respondError(response, "report retrieval", error);
  }
}

async function createReport(request, response) {
  const validation = validateCreateInput(request.body);
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  let reservation;
  try {
    await ensureFitCheckIndexes();
    const resume = await Resume.findOne({
      _id: validation.value.resumeId,
      owner: request.user._id,
    }).lean();
    if (!resume) {
      return response.status(404).json({ message: "Saved resume not found." });
    }

    const resumeContent = cleanResumeForAnalysis(resume);
    const resumeHash = resumeContentHash(resumeContent);
    const descriptionHash = jobDescriptionHash(validation.value.jobDescription);
    const fingerprint = reportFingerprint(
      request.user._id,
      resume._id,
      resumeHash,
      descriptionHash,
    );

    const previous = await findReportByFingerprint(fingerprint);
    if (previous?.status === "completed") {
      return response.status(200).json({
        report: formatReport(previous),
        reused: true,
      });
    }
    if (previous?.status === "processing") {
      const staleAt = new Date(Date.now() - PROCESSING_STALE_AFTER_MS);
      if (previous.processingStartedAt >= staleAt) {
        return response.status(202).json({
          report: { _id: previous._id.toString(), status: "processing" },
          reused: true,
        });
      }
      await FitCheckReport.deleteOne({
        _id: previous._id,
        status: "processing",
        processingStartedAt: previous.processingStartedAt,
      });
    }

    reservation = await createReservation(
      fingerprint,
      resume,
      validation.value.jobDescription,
    );
    if (reservation.reused) {
      return response.status(200).json({
        report: formatReport(reservation.report),
        reused: true,
      });
    }
    if (reservation.inProgress) {
      return response.status(202).json({
        report: { _id: reservation.report?._id?.toString(), status: "processing" },
        reused: true,
      });
    }

    assertGeminiConfigured();
    await reserveDailyUsage(FitCheckUsage, request.user._id);
    const analysis = await analyzeResumeFit({
      resume: resumeContent,
      jobDescription: validation.value.jobDescription,
    });

    reservation.report.set({
      status: "completed",
      scores: analysis.scores,
      strengths: analysis.strengths,
      skillGaps: analysis.skillGaps,
      weaknesses: analysis.weaknesses,
      missingKeywords: analysis.missingKeywords,
    });
    await reservation.report.save();
    return response.status(201).json({ report: formatReport(reservation.report), reused: false });
  } catch (error) {
    if (reservation?.created) await releaseReservation(reservation.report, error);
    return respondError(response, "analysis", error);
  }
}

async function createShareLink(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(404).json({ message: "Fit Check report not found." });
  }
  try {
    const token = crypto.randomBytes(32).toString("base64url");
    const report = await FitCheckReport.findOneAndUpdate(
      { _id: request.params.id, owner: request.user._id, status: "completed" },
      { $set: { shareTokenHash: crypto.createHash("sha256").update(token).digest("hex"), shareCreatedAt: new Date() } },
      { new: true },
    ).select("_id");
    if (!report) {
      return response.status(404).json({ message: "Fit Check report not found." });
    }
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
    return response.status(201).json({
      shareUrl: `${clientUrl}/fit-check/shared/${token}`,
    });
  } catch (error) {
    return respondError(response, "share link creation", error);
  }
}

async function revokeShareLink(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(404).json({ message: "Fit Check report not found." });
  }
  try {
    const report = await FitCheckReport.findOneAndUpdate(
      { _id: request.params.id, owner: request.user._id },
      { $unset: { shareTokenHash: 1 }, $set: { shareCreatedAt: null } },
      { new: true },
    ).select("_id");
    if (!report) {
      return response.status(404).json({ message: "Fit Check report not found." });
    }
    return response.status(200).json({ message: "Share link revoked." });
  } catch (error) {
    return respondError(response, "share link revocation", error);
  }
}

async function getSharedReport(request, response) {
  if (!SHARE_TOKEN_PATTERN.test(request.params.token)) {
    return response.status(404).json({ message: "Shared Fit Check report not found." });
  }
  try {
    const tokenHash = crypto.createHash("sha256").update(request.params.token).digest("hex");
    const report = await FitCheckReport.findOne({
      shareTokenHash: tokenHash,
      status: "completed",
    })
      .select("scores strengths skillGaps weaknesses missingKeywords createdAt")
      .lean();
    if (!report) {
      return response.status(404).json({ message: "Shared Fit Check report not found." });
    }
    response.set("Cache-Control", "private, no-store");
    return response.status(200).json({ report: formatSharedReport(report) });
  } catch (error) {
    return respondError(response, "shared report retrieval", error);
  }
}

module.exports = {
  createReport,
  createShareLink,
  getReport,
  getSharedReport,
  listReports,
  listResumes,
  revokeShareLink,
};
