import { useState } from "react";
import { fitCheckApi } from "./api.js";

const SECTION_LABELS = {
  summary: "Professional summary",
  workExperience: "Work experience",
  projects: "Projects",
  education: "Education",
  achievements: "Achievements",
};

function suggestionLabel(suggestion) {
  const { section, index, field } = suggestion.target;
  const entryNumber = index === null ? "" : ` ${index + 1}`;
  const fieldLabel = field === "responsibilities" ? "responsibilities" : field;
  return `${SECTION_LABELS[section]}${entryNumber} · ${fieldLabel}`;
}

function createPreview(resume, suggestions, acceptedIds) {
  const preview = JSON.parse(JSON.stringify(resume));
  const suffix = " - AI Coach";
  preview.title = `${resume.title.slice(0, 120 - suffix.length).trimEnd()}${suffix}`;
  for (const suggestion of suggestions) {
    if (!acceptedIds.has(suggestion.id)) continue;
    const { section, index, field } = suggestion.target;
    if (section === "summary") preview.summary = suggestion.suggestedText;
    else preview[section][index][field] = suggestion.suggestedText;
  }
  return preview;
}

function ResumePreview({ resume }) {
  return (
    <section className="resume-coach-preview" aria-label="Improved resume preview">
      <div className="resume-coach-preview-heading">
        <p className="fit-check-eyebrow">VERSION PREVIEW</p>
        <h3>{resume.title}</h3>
        {resume.personalInfo?.fullName && <p>{resume.personalInfo.fullName}</p>}
        {resume.personalInfo?.email && <p>{resume.personalInfo.email}</p>}
        {resume.personalInfo?.phone && <p>{resume.personalInfo.phone}</p>}
        {resume.personalInfo?.location && <p>{resume.personalInfo.location}</p>}
      </div>
      {resume.summary && (
        <section>
          <h4>Professional summary</h4>
          <p>{resume.summary}</p>
        </section>
      )}
      {resume.workExperience?.length > 0 && (
        <section>
          <h4>Work experience</h4>
          {resume.workExperience.map((entry, index) => (
            <article key={`${entry.company}-${entry.jobTitle}-${index}`}>
              <strong>{entry.jobTitle}{entry.company ? ` · ${entry.company}` : ""}</strong>
              {entry.responsibilities && <p>{entry.responsibilities}</p>}
              {entry.description && <p>{entry.description}</p>}
              {entry.location && <p>{entry.location}</p>}
            </article>
          ))}
        </section>
      )}
      {resume.projects?.length > 0 && (
        <section>
          <h4>Projects</h4>
          {resume.projects.map((entry, index) => (
            <article key={`${entry.name}-${index}`}>
              <strong>{entry.name}</strong>
              {entry.description && <p>{entry.description}</p>}
              {entry.technologies?.length > 0 && <p>{entry.technologies.join(", ")}</p>}
            </article>
          ))}
        </section>
      )}
      {resume.education?.length > 0 && (
        <section>
          <h4>Education</h4>
          {resume.education.map((entry, index) => (
            <article key={`${entry.institution}-${entry.degree}-${index}`}>
              <strong>{entry.degree}{entry.institution ? ` · ${entry.institution}` : ""}</strong>
              {entry.fieldOfStudy && <p>{entry.fieldOfStudy}</p>}
              {entry.description && <p>{entry.description}</p>}
            </article>
          ))}
        </section>
      )}
      {resume.skills && (
        <section>
          <h4>Skills</h4>
          <p>{[
            ...(resume.skills.languages || []),
            ...(resume.skills.frameworks || []),
            ...(resume.skills.tools || []),
          ].join(", ")}</p>
        </section>
      )}
      {resume.achievements?.length > 0 && (
        <section>
          <h4>Achievements</h4>
          {resume.achievements.map((entry, index) => (
            <article key={`${entry.title}-${index}`}>
              <strong>{entry.title}</strong>
              {entry.issuer && <p>{entry.issuer}</p>}
              {entry.description && <p>{entry.description}</p>}
            </article>
          ))}
        </section>
      )}
    </section>
  );
}

export default function ResumeCoachPanel({ reportId }) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState(null);
  const [resume, setResume] = useState(null);
  const [decisions, setDecisions] = useState({});
  const [reviewing, setReviewing] = useState(false);
  const [savedVersion, setSavedVersion] = useState(null);

  async function generateSuggestions() {
    setExpanded(true);
    setLoading(true);
    setError("");
    setSuggestions(null);
    setResume(null);
    setDecisions({});
    setReviewing(false);
    setSavedVersion(null);
    try {
      const result = await fitCheckApi.coach(reportId);
      if (result.savedVersion) {
        setSavedVersion(result.savedVersion);
      } else {
        if (!Array.isArray(result.suggestions)) {
          throw new Error("The AI service response did not contain a suggestion list.");
        }
        setSuggestions(result.suggestions);
        setResume(result.resume);
      }
    } catch (requestError) {
      setError(requestError.message || "Could not generate resume suggestions.");
    } finally {
      setLoading(false);
    }
  }

  function setDecision(id, decision) {
    setDecisions((current) => ({ ...current, [id]: decision }));
    setReviewing(false);
  }

  const acceptedIds = new Set(
    Object.entries(decisions)
      .filter(([, decision]) => decision === "accepted")
      .map(([id]) => id),
  );
  const preview = resume && suggestions
    ? createPreview(resume, suggestions, acceptedIds)
    : null;

  async function saveVersion() {
    if (!acceptedIds.size || !reviewing || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await fitCheckApi.saveCoach(reportId, [...acceptedIds]);
      setSavedVersion(result.resume);
    } catch (requestError) {
      setError(requestError.message || "Could not save this resume version.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="resume-coach-panel" aria-label="AI Resume Coach">
      <div className="resume-coach-intro">
        <div>
          <p className="fit-check-eyebrow">TAKE THE NEXT STEP</p>
          <h3>AI Resume Coach</h3>
          <p>Review evidence-based edits for this resume and job. Nothing changes until you accept it.</p>
        </div>
        {!expanded && (
          <button
            type="button"
            className="fit-check-button"
            onClick={generateSuggestions}
          >
            Improve this resume
          </button>
        )}
      </div>

      {expanded && (
        <div className="resume-coach-content">
          {loading && <p className="fit-check-loading" role="status">Generating suggestions…</p>}
          {error && <div className="resume-coach-error" role="alert">
            <p>{error}</p>
            {!savedVersion && !saving && (
              <button type="button" className="fit-check-text-button" onClick={generateSuggestions}>
                Generate again
              </button>
            )}
          </div>}
          {suggestions && !suggestions.length && (
            <p className="fit-check-inline-message" role="status">
              No safe text improvements were found. Your resume has not been changed.
            </p>
          )}
          {suggestions?.map((suggestion) => (
            <article className="resume-coach-suggestion" key={suggestion.id}>
              <div className="resume-coach-suggestion-heading">
                <h4>{suggestionLabel(suggestion)}</h4>
                <span className={`resume-coach-decision${decisions[suggestion.id] ? ` resume-coach-decision--${decisions[suggestion.id]}` : ""}`}>
                  {decisions[suggestion.id] || "Not reviewed"}
                </span>
              </div>
              <div className="resume-coach-comparison">
                <div>
                  <h5>Original</h5>
                  <p>{suggestion.originalText}</p>
                </div>
                <div>
                  <h5>Suggested</h5>
                  <p>{suggestion.suggestedText}</p>
                </div>
              </div>
              <p className="resume-coach-reason"><strong>Why:</strong> {suggestion.reason}</p>
              <p className="resume-coach-evidence"><strong>Resume evidence:</strong> “{suggestion.sourceEvidence}”</p>
              <div className="resume-coach-decision-actions">
                <button
                  type="button"
                  className="fit-check-button fit-check-button--secondary"
                  aria-pressed={decisions[suggestion.id] === "accepted"}
                  onClick={() => setDecision(suggestion.id, "accepted")}
                  disabled={saving || Boolean(savedVersion)}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="fit-check-text-button"
                  aria-pressed={decisions[suggestion.id] === "rejected"}
                  onClick={() => setDecision(suggestion.id, "rejected")}
                  disabled={saving || Boolean(savedVersion)}
                >
                  Reject
                </button>
              </div>
            </article>
          ))}

          {suggestions?.length > 0 && (
            <div className="resume-coach-review-actions">
              <button
                type="button"
                className="fit-check-button fit-check-button--secondary"
                onClick={() => setReviewing(true)}
                disabled={!acceptedIds.size || saving || Boolean(savedVersion)}
              >
                Review accepted changes
              </button>
            </div>
          )}
          {reviewing && preview && (
            <>
              <ResumePreview resume={preview} />
              <div className="resume-coach-save-actions">
                <button
                  type="button"
                  className="fit-check-button"
                  onClick={saveVersion}
                  disabled={saving || !acceptedIds.size || Boolean(savedVersion)}
                >
                  {saving ? "Saving version…" : "Save as New Version"}
                </button>
                <span>Only accepted suggestions will be included.</span>
              </div>
            </>
          )}
          {savedVersion && (
            <div className="resume-coach-success" role="status">
              <p><strong>{savedVersion.title}</strong> was saved as a new resume version. Your original is unchanged.</p>
              <a href={`/dashboard/resumes/${encodeURIComponent(savedVersion._id)}`}>Edit this version</a>
              <a href="/dashboard/resumes">View Resume Workspace</a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
