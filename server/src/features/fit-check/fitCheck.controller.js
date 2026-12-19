const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Resume = require("../../models/Resume");
const FitCheckReport = require("./models/FitCheckReport");
const FitCheckUsage = require("./models/FitCheckUsage");
const {
  cleanResumeForAnalysis,
  jobDescriptionHash,
  resumeContentHash,
  resumeSnapshotHash,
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
const {
  GeminiResumeCoachError,
  assertGeminiConfigured: assertResumeCoachGeminiConfigured,
  suggestResumeImprovements,
} = require("./services/geminiResumeCoach.service");
const {
  applyAcceptedSuggestions,
  cleanResumeForCoach,
  isResumeSnapshotCurrent,
  validateAcceptedSuggestionIds,
} = require("./resumeCoach.validation");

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

function respondCoachError(response, operation, error) {
  if (error instanceof GeminiResumeCoachError || error instanceof DailyUsageLimitError) {
    if (error.status >= 500) logFitCheckError(operation, error);
    return response.status(error.status).json({ message: error.message });
  }
  logFitCheckError(operation, error);
  return response.status(500).json({
    message: "Unable to complete AI Resume Coach. Please try again.",
  });
}

function coachResumeResponse(resume) {
  const {
    owner,
    __v,
    ...publicResume
  } = resume;
  return publicResume;
}

function coachSuggestionResponse(suggestions) {
  return suggestions.map((suggestion) => ({
    id: suggestion.id,
    target: suggestion.target,
    originalText: suggestion.originalText,
    suggestedText: suggestion.suggestedText,
    reason: suggestion.reason,
    sourceEvidence: suggestion.sourceEvidence,
  }));
}

function coachSaveResponse(response, resume, status) {
  return response.status(status).json({
    resume: {
      _id: resume._id.toString(),
      title: resume.title,
    },
  });
}

function coachedResumeTitle(title) {
  const suffix = " - AI Coach";
  return `${title.slice(0, 120 - suffix.length).trimEnd()}${suffix}`;
}

async function getOwnedCompletedReport(id, owner) {
  if (!mongoose.isValidObjectId(id)) return null;
  return FitCheckReport.findOne({ _id: id, owner, status: "completed" });
}

async function generateResumeCoach(request, response) {
  try {
    const report = await getOwnedCompletedReport(request.params.id, request.user._id);
    if (!report) {
      return response.status(404).json({ message: "Fit Check report not found." });
    }
    if (report.coachSave?.status === "saved") {
      const savedVersion = await Resume.findOne({
        _id: report.coachSave.resumeId,
        owner: request.user._id,
      }).select("_id title").lean();
      if (!savedVersion) {
        const sourceResume = await Resume.findOne({
          _id: report.resume,
          owner: request.user._id,
        }).lean();
        if (!sourceResume) {
          return response.status(404).json({ message: "Saved resume not found." });
        }
        if (!isResumeSnapshotCurrent(sourceResume, report)) {
          return response.status(409).json({
            message: "This resume has changed since the Fit Check. Run a new Fit Check before using Resume Coach.",
          });
        }

        const resetResult = await FitCheckReport.updateOne(
          {
            _id: report._id,
            owner: request.user._id,
            status: "completed",
            "coachSave.status": "saved",
            "coachSave.resumeId": report.coachSave.resumeId,
          },
          { $unset: { coachSave: "" } },
        );
        if (resetResult.modifiedCount !== 1) {
          return response.status(409).json({
            message: "Resume Coach changed while loading. Reload the Fit Check report and try again.",
          });
        }
        if (report.coachSuggestions.length) {
          response.set("Cache-Control", "private, no-store");
          return response.status(200).json({
            suggestions: coachSuggestionResponse(report.coachSuggestions),
            resume: coachResumeResponse(sourceResume),
          });
        }
      }
      if (savedVersion) {
        response.set("Cache-Control", "private, no-store");
        return response.status(200).json({
          savedVersion: {
            _id: savedVersion._id.toString(),
            title: savedVersion.title,
          },
        });
      }
    }
    if (report.coachSave?.status === "saving") {
      return response.status(409).json({
        message: "A Resume Coach version is already being saved. Try again shortly.",
      });
    }
    const resume = await Resume.findOne({
      _id: report.resume,
      owner: request.user._id,
    }).lean();
    if (!resume) {
      return response.status(404).json({ message: "Saved resume not found." });
    }
    if (!isResumeSnapshotCurrent(resume, report)) {
      return response.status(409).json({
        message: "This resume has changed since the Fit Check. Run a new Fit Check before using Resume Coach.",
      });
    }

    assertResumeCoachGeminiConfigured();
    await reserveDailyUsage(FitCheckUsage, request.user._id);
    const suggestions = await suggestResumeImprovements({
      resume: cleanResumeForCoach(resume),
      jobDescription: report.jobDescription,
    });

    const latestResume = await Resume.findOne({
      _id: report.resume,
      owner: request.user._id,
    }).lean();
    if (!latestResume || !isResumeSnapshotCurrent(latestResume, report)) {
      return response.status(409).json({
        message: "This resume changed while suggestions were being generated. Run a new Fit Check.",
      });
    }

    const storedSuggestions = suggestions.map((suggestion) => ({
      ...suggestion,
      id: crypto.randomUUID(),
    }));
    const updatedReport = await FitCheckReport.findOneAndUpdate(
      {
        _id: report._id,
        owner: request.user._id,
        status: "completed",
        coachSave: { $exists: false },
      },
      { $set: { coachSuggestions: storedSuggestions } },
      { new: true },
    );
    if (!updatedReport) {
      return response.status(409).json({
        message: "A Resume Coach version is already being saved. Reload the report and try again.",
      });
    }
    response.set("Cache-Control", "private, no-store");
    return response.status(200).json({
      suggestions: coachSuggestionResponse(updatedReport.coachSuggestions),
      resume: coachResumeResponse(latestResume),
    });
  } catch (error) {
    return respondCoachError(response, "suggestion generation", error);
  }
}

async function saveCoachedResume(request, response) {
  try {
    let report = await getOwnedCompletedReport(request.params.id, request.user._id);
    if (!report) {
      return response.status(404).json({ message: "Fit Check report not found." });
    }
    const acceptedValidation = validateAcceptedSuggestionIds(
      request.body,
      report.coachSuggestions,
    );
    if (acceptedValidation.error) {
      return response.status(400).json({ message: acceptedValidation.error });
    }
    const acceptedIds = acceptedValidation.value;
    const requestHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(acceptedIds))
      .digest("hex");

    if (report.coachSave) {
      if (report.coachSave.requestHash !== requestHash) {
        return response.status(409).json({
          message: "A different Resume Coach version has already been saved for this report.",
        });
      }
      const savedResume = await Resume.findOne({
        _id: report.coachSave.resumeId,
        owner: request.user._id,
      }).lean();
      if (savedResume && report.coachSave.status === "saved") {
        response.set("Cache-Control", "private, no-store");
        return coachSaveResponse(response, savedResume, 200);
      }
      if (report.coachSave.status === "saved") {
        return response.status(409).json({
          message: "The saved Coach version was removed. Reopen Resume Coach to review and save a new version.",
        });
      }
    }

    const resume = await Resume.findOne({
      _id: report.resume,
      owner: request.user._id,
    }).lean();
    if (!resume) {
      return response.status(404).json({ message: "Saved resume not found." });
    }
    if (!isResumeSnapshotCurrent(resume, report)) {
      return response.status(409).json({
        message: "This resume has changed since the Fit Check. Generate new suggestions before saving.",
      });
    }

    let resumeId = report.coachSave?.resumeId;
    if (!resumeId) {
      const candidateId = new mongoose.Types.ObjectId();
      const claimedReport = await FitCheckReport.findOneAndUpdate(
        {
          _id: report._id,
          owner: request.user._id,
          status: "completed",
          coachSave: { $exists: false },
          "coachSuggestions.id": { $all: acceptedIds },
        },
        {
          $set: {
            coachSave: {
              requestHash,
              resumeId: candidateId,
              status: "saving",
              savedAt: null,
            },
          },
        },
        { new: true },
      );
      if (claimedReport) {
        report = claimedReport;
        resumeId = candidateId;
      } else {
        report = await getOwnedCompletedReport(request.params.id, request.user._id);
        if (!report?.coachSave || report.coachSave.requestHash !== requestHash) {
          return response.status(409).json({
            message: "Resume Coach suggestions changed. Review the current suggestions before saving.",
          });
        }
        resumeId = report.coachSave.resumeId;
      }
    }

    const currentResume = await Resume.findOne({
      _id: report.resume,
      owner: request.user._id,
    }).lean();
    if (!currentResume || !isResumeSnapshotCurrent(currentResume, report)) {
      return response.status(409).json({
        message: "This resume has changed since the Fit Check. Generate new suggestions before saving.",
      });
    }
    const savedIds = new Set(acceptedIds);
    const acceptedSuggestions = report.coachSuggestions.filter((suggestion) =>
      savedIds.has(suggestion.id),
    );
    const applied = applyAcceptedSuggestions(currentResume, acceptedSuggestions);
    if (applied.error) {
      return response.status(409).json({ message: applied.error });
    }

    const {
      _id,
      owner,
      __v,
      createdAt,
      updatedAt,
      ...versionContent
    } = applied.value;
    const versionTitle = coachedResumeTitle(currentResume.title);
    let newResume;
    try {
      newResume = await Resume.create({
        ...versionContent,
        _id: resumeId,
        owner: request.user._id,
        title: versionTitle,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      newResume = await Resume.findOne({
        _id: resumeId,
        owner: request.user._id,
      });
      if (!newResume) throw error;
    }

    await FitCheckReport.updateOne(
      {
        _id: report._id,
        owner: request.user._id,
        "coachSave.requestHash": requestHash,
      },
      {
        $set: {
          "coachSave.status": "saved",
          "coachSave.savedAt": new Date(),
        },
      },
    );
    response.set("Cache-Control", "private, no-store");
    return coachSaveResponse(response, newResume, 201);
  } catch (error) {
    return respondCoachError(response, "version saving", error);
  }
}

async function findReportByFingerprint(fingerprint) {
  return FitCheckReport.findOne(fingerprint);
}

async function refreshReportResumeSnapshot(report, resume) {
  const snapshotHash = resumeSnapshotHash(resume);
  if (
    report.resumeSnapshotHash === snapshotHash &&
    report.resumeTitle === resume.title
  ) {
    return;
  }
  report.resumeSnapshotHash = snapshotHash;
  report.resumeTitle = resume.title;
  report.coachSuggestions = [];
  report.coachSave = undefined;
  await report.save();
}

async function createReservation(fingerprint, resume, jobDescription) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const report = await FitCheckReport.create({
        ...fingerprint,
        resumeTitle: resume.title,
        resumeSnapshotHash: resumeSnapshotHash(resume),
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
      await refreshReportResumeSnapshot(previous, resume);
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
      await refreshReportResumeSnapshot(reservation.report, resume);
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
  generateResumeCoach,
  getReport,
  getSharedReport,
  listReports,
  listResumes,
  revokeShareLink,
  saveCoachedResume,
};
