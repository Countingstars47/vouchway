import { useEffect, useState } from "react";
import { getToken } from "../../common/session.js";
import { fitCheckApi } from "./api.js";
import ResumeCoachPanel from "./ResumeCoachPanel.jsx";
import "./fitCheck.css";

const SCORE_CATEGORIES = [
  ["skills", "Skills", 40],
  ["experience", "Experience", 30],
  ["projects", "Projects", 20],
  ["education", "Education", 10],
];

function formattedDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function WorkspaceHeader({ backHref = "/dashboard/resumes" }) {
  return (
    <header className="fit-check-header">
      <a className="fit-check-brand" href="/dashboard" aria-label="VouchWay home">
        <span className="fit-check-brand-icon">V</span>
        <span>VouchWay<span className="fit-check-brand-period">.</span></span>
      </a>
      <a className="fit-check-back" href={backHref}>← Resume workspace</a>
    </header>
  );
}

function ScoreBreakdown({ scores }) {
  return (
    <div className="fit-check-score-breakdown">
      {SCORE_CATEGORIES.map(([key, label, maximum]) => {
        const score = scores?.[key] ?? 0;
        return (
          <div className="fit-check-score-row" key={key}>
            <div className="fit-check-score-label">
              <span>{label}</span>
              <strong>{score} / {maximum}</strong>
            </div>
            <div
              className="fit-check-score-track"
              role="progressbar"
              aria-label={`${label} score`}
              aria-valuemin={0}
              aria-valuemax={maximum}
              aria-valuenow={score}
            >
              <span style={{ width: `${(score / maximum) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReportResults({ report, onShare, onRevoke, shareUrl, sharing, shareMessage }) {
  return (
    <section className="fit-check-results" aria-label="Fit Check report">
      <div className="fit-check-result-heading">
        <div>
          <p className="fit-check-eyebrow">YOUR FIT CHECK</p>
          <h2>{report.resumeTitle || "Shared report"}</h2>
          {report.createdAt && <p className="fit-check-date">{formattedDate(report.createdAt)}</p>}
        </div>
        <div className="fit-check-total" aria-label={`Overall fit score: ${report.scores.total} out of 100`}>
          <strong>{report.scores.total}</strong><span>/ 100</span>
          <small>Resume fit</small>
        </div>
      </div>

      <ScoreBreakdown scores={report.scores} />

      <div className="fit-check-result-grid">
        <section className="fit-check-result-card">
          <h3>Top matching strengths</h3>
          {report.strengths.length ? (
            <ul className="fit-check-evidence-list">
              {report.strengths.map((item, index) => (
                <li key={`${item.text}-${index}`}>
                  <strong>{item.text}</strong><span>{item.evidence}</span>
                </li>
              ))}
            </ul>
          ) : <p>No strong matching strengths were supported by the resume.</p>}
        </section>
        <section className="fit-check-result-card">
          <h3>Skill gaps</h3>
          {report.skillGaps.length ? (
            <ul className="fit-check-evidence-list">
              {report.skillGaps.map((item, index) => (
                <li key={`${item.skill}-${index}`}>
                  <strong>{item.skill}</strong><span>{item.reason}</span>
                </li>
              ))}
            </ul>
          ) : <p>No specific skill gaps were identified.</p>}
        </section>
        <section className="fit-check-result-card">
          <h3>Weaknesses to consider</h3>
          {report.weaknesses.length ? (
            <ul className="fit-check-evidence-list">
              {report.weaknesses.map((item, index) => (
                <li key={`${item.area}-${index}`}>
                  <strong>{item.area}</strong><span>{item.evidence}</span>
                </li>
              ))}
            </ul>
          ) : <p>No specific weaknesses were identified.</p>}
        </section>
        <section className="fit-check-result-card">
          <h3>Missing keywords</h3>
          {report.missingKeywords.length ? (
            <ul className="fit-check-keyword-list">
              {report.missingKeywords.map((keyword, index) => <li key={`${keyword}-${index}`}>{keyword}</li>)}
            </ul>
          ) : <p>No important missing keywords were identified.</p>}
        </section>
      </div>

      {onShare && <ResumeCoachPanel key={report._id} reportId={report._id} />}

      {onShare && (
        <div className="fit-check-share-panel">
          <div>
            <h3>Share this report</h3>
            <p>The read-only link excludes your resume, job description, and account details.</p>
          </div>
          <div className="fit-check-share-actions">
            <button type="button" className="fit-check-button fit-check-button--secondary" onClick={onShare} disabled={sharing}>
              {sharing ? "Creating link…" : "Create share link"}
            </button>
            {report.hasShareLink && (
              <button type="button" className="fit-check-text-button" onClick={onRevoke}>
                Revoke existing link
              </button>
            )}
          </div>
          {shareUrl && (
            <label className="fit-check-share-url">
              <span>Share URL</span>
              <input readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
            </label>
          )}
          {shareMessage && <p className="fit-check-inline-message" role="status">{shareMessage}</p>}
        </div>
      )}
    </section>
  );
}

function PrivateFitCheck() {
  const [resumes, setResumes] = useState([]);
  const [reports, setReports] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [report, setReport] = useState(null);
  const [shareUrl, setShareUrl] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return undefined;
    }
    let active = true;
    Promise.all([fitCheckApi.resumes(), fitCheckApi.list()])
      .then(([resumeResult, reportResult]) => {
        if (!active) return;
        setResumes(resumeResult.resumes || []);
        setReports(reportResult.reports || []);
        setResumeId(resumeResult.resumes?.[0]?._id || "");
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Could not load AI Fit Check.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function loadReport(id, waitForCompletion = false) {
    let result = await fitCheckApi.get(id);
    for (let attempt = 0; waitForCompletion && result.report?.status === "processing" && attempt < 30; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
      result = await fitCheckApi.get(id);
    }
    if (result.report?.status === "processing") {
      setError("This report is still processing. Select it from history in a moment.");
      return;
    }
    setReport(result.report);
    setShareUrl("");
    setShareMessage("");
    setError("");
  }

  async function submitAnalysis(event) {
    event.preventDefault();
    setError("");
    setReport(null);
    setShareUrl("");
    setAnalyzing(true);
    try {
      const result = await fitCheckApi.create({ resumeId, jobDescription });
      if (result.report?._id) {
        await loadReport(result.report._id, result.report.status === "processing");
      } else if (result.report) {
        setReport(result.report);
      } else {
        setError("The analysis response did not include a report.");
      }
      const latest = await fitCheckApi.list();
      setReports(latest.reports || []);
    } catch (requestError) {
      setError(requestError.message || "Could not analyze this resume.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function createShareLink() {
    if (!report?._id) return;
    setSharing(true);
    setShareMessage("");
    setError("");
    try {
      const result = await fitCheckApi.share(report._id);
      setShareUrl(result.shareUrl);
      setShareMessage("Anyone with this link can view the sanitized report.");
      setReport((current) => ({ ...current, hasShareLink: true }));
    } catch (requestError) {
      setError(requestError.message || "Could not create a share link.");
    } finally {
      setSharing(false);
    }
  }

  async function revokeShareLink() {
    if (!report?._id) return;
    setError("");
    setShareMessage("");
    try {
      await fitCheckApi.revokeShare(report._id);
      setShareUrl("");
      setReport((current) => ({ ...current, hasShareLink: false }));
      setShareMessage("The share link has been revoked.");
    } catch (requestError) {
      setError(requestError.message || "Could not revoke the share link.");
    }
  }

  async function openHistoryReport(id) {
    setError("");
    setShareUrl("");
    try {
      await loadReport(id, true);
    } catch (requestError) {
      setError(requestError.message || "Could not load this report.");
    }
  }

  return (
    <main className="fit-check-page">
      <WorkspaceHeader />
      <div className="fit-check-content">
        <div className="fit-check-page-heading">
          <p className="fit-check-eyebrow">CAREER TOOLKIT</p>
          <h1>AI Fit Check</h1>
          <p>Compare a saved resume with a job description using evidence from your experience.</p>
        </div>

        {error && <p className="fit-check-notice" role="alert">{error}</p>}
        {loading ? (
          <p className="fit-check-loading" role="status">Loading your saved resumes…</p>
        ) : (
          <div className="fit-check-layout">
            <div className="fit-check-main-column">
              <form className="fit-check-form" onSubmit={submitAnalysis}>
                <label htmlFor="fit-check-resume">Saved resume</label>
                {resumes.length ? (
                  <select id="fit-check-resume" value={resumeId} onChange={(event) => setResumeId(event.target.value)} required>
                    {resumes.map((resume) => (
                      <option key={resume._id} value={resume._id}>{resume.title}</option>
                    ))}
                  </select>
                ) : (
                  <p className="fit-check-empty">Create a resume in Resume Workspace before starting a Fit Check.</p>
                )}
                <label htmlFor="fit-check-description">Job description</label>
                <textarea
                  id="fit-check-description"
                  value={jobDescription}
                  onChange={(event) => setJobDescription(event.target.value)}
                  minLength={20}
                  maxLength={20000}
                  placeholder="Paste the full job description here…"
                  required
                />
                <div className="fit-check-form-footer">
                  <span>{jobDescription.length.toLocaleString()} / 20,000 characters · 10 Fit Check and Coach requests per Dhaka day</span>
                  <button className="fit-check-button" type="submit" disabled={!resumes.length || analyzing || jobDescription.trim().length < 20}>
                    {analyzing ? "Analyzing…" : "Check resume fit"}
                  </button>
                </div>
              </form>

              {analyzing && <p className="fit-check-loading" role="status">Analyzing your resume against this role…</p>}
              {report && report.status === "completed" && (
                <ReportResults
                  report={report}
                  onShare={createShareLink}
                  onRevoke={revokeShareLink}
                  shareUrl={shareUrl}
                  sharing={sharing}
                  shareMessage={shareMessage}
                />
              )}
            </div>

            <aside className="fit-check-history">
              <h2>Previous reports</h2>
              {reports.length ? (
                <ul>
                  {reports.map((item) => (
                    <li key={item._id}>
                      <button type="button" onClick={() => openHistoryReport(item._id)}>
                        <strong>{item.resumeTitle}</strong>
                        <span>{item.status === "completed" ? `${item.scores?.total ?? 0} / 100` : "Processing"}</span>
                        <small>{formattedDate(item.createdAt)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p>Completed Fit Check reports will appear here.</p>}
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

function SharedFitCheck({ token }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fitCheckApi.shared(token)
      .then((result) => {
        if (active) setReport(result.report);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "This shared report is unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  return (
    <main className="fit-check-page">
      <WorkspaceHeader backHref="/" />
      <div className="fit-check-content fit-check-shared-content">
        {loading && <p className="fit-check-loading" role="status">Loading shared report…</p>}
        {error && <p className="fit-check-notice" role="alert">{error}</p>}
        {report && (
          <>
            <div className="fit-check-page-heading">
              <p className="fit-check-eyebrow">SHARED REPORT</p>
              <h1>AI Fit Check</h1>
              <p>Read-only resume fit report · {formattedDate(report.createdAt)}</p>
            </div>
            <ReportResults report={report} />
          </>
        )}
      </div>
    </main>
  );
}

export default function FitCheckPage() {
  const match = window.location.pathname.match(/^\/fit-check\/shared\/([^/]+)\/?$/);
  return match
    ? <SharedFitCheck token={decodeURIComponent(match[1])} />
    : <PrivateFitCheck />;
}
