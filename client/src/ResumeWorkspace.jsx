import { useEffect, useMemo, useRef, useState } from "react";
import { apiBlob, apiRequest, ApiError, TOKEN_KEY } from "./api.js";
import "./ResumeWorkspace.css";

const PERSONAL_FIELDS = [
  { name: "fullName", label: "Full name", placeholder: "Your name" },
  { name: "email", label: "Email", type: "email", placeholder: "you@example.com" },
  { name: "phone", label: "Phone", type: "tel", placeholder: "+880 ..." },
  { name: "location", label: "Location", placeholder: "City, Country" },
  { name: "linkedin", label: "LinkedIn", type: "url", placeholder: "https://linkedin.com/in/you" },
  { name: "portfolio", label: "Portfolio", type: "url", placeholder: "https://example.com" },
  { name: "github", label: "GitHub", type: "url", placeholder: "https://github.com/you" },
];

const SECTION_LINKS = [
  ["personal", "Personal information"],
  ["summary", "Professional summary"],
  ["education", "Education"],
  ["experience", "Work experience"],
  ["projects", "Projects"],
  ["skills", "Skills"],
  ["achievements", "Achievements"],
];

const ENTRY_CONFIG = {
  education: {
    title: "Education",
    fields: [
      { name: "institution", label: "Institution", required: true },
      { name: "degree", label: "Degree" },
      { name: "fieldOfStudy", label: "Field of study" },
      { name: "startDate", label: "Start date", type: "date" },
      { name: "endDate", label: "End date", type: "date" },
      { name: "currentlyStudying", label: "I currently study here", type: "checkbox" },
      { name: "description", label: "Description", type: "textarea" },
    ],
    empty: {
      institution: "",
      degree: "",
      fieldOfStudy: "",
      startDate: "",
      endDate: "",
      currentlyStudying: false,
      description: "",
    },
  },
  workExperience: {
    title: "Work experience",
    fields: [
      { name: "jobTitle", label: "Job title", required: true },
      { name: "company", label: "Company" },
      {
        name: "employmentType",
        label: "Employment type",
        type: "select",
        options: ["Full-time", "Part-time", "Contract", "Internship", "Freelance"],
      },
      { name: "location", label: "Location" },
      { name: "startDate", label: "Start date", type: "date" },
      { name: "endDate", label: "End date", type: "date" },
      { name: "currentlyWorking", label: "I currently work here", type: "checkbox" },
      { name: "responsibilities", label: "Responsibilities", type: "textarea" },
      { name: "description", label: "Description", type: "textarea" },
    ],
    empty: {
      company: "",
      jobTitle: "",
      employmentType: "",
      location: "",
      startDate: "",
      endDate: "",
      currentlyWorking: false,
      responsibilities: "",
      description: "",
    },
  },
  projects: {
    title: "Projects",
    fields: [
      { name: "name", label: "Project name", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "technologies", label: "Technologies", placeholder: "e.g. React, Node.js" },
      { name: "projectUrl", label: "Project URL", type: "url" },
      { name: "githubUrl", label: "GitHub URL", type: "url" },
      { name: "startDate", label: "Start date", type: "date" },
      { name: "endDate", label: "End date", type: "date" },
    ],
    empty: {
      name: "",
      description: "",
      technologies: [],
      projectUrl: "",
      githubUrl: "",
      startDate: "",
      endDate: "",
    },
  },
  achievements: {
    title: "Achievements",
    fields: [
      { name: "title", label: "Achievement", required: true },
      { name: "issuer", label: "Issuer" },
      { name: "date", label: "Date", type: "date" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "credentialUrl", label: "Credential URL", type: "url" },
    ],
    empty: {
      title: "",
      issuer: "",
      date: "",
      description: "",
      credentialUrl: "",
    },
  },
};

function formattedDate(value) {
  if (!value) return "Not updated yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not updated yet";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function dateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function currentResumeId() {
  const match = window.location.pathname.match(
    /^\/dashboard\/resumes\/([^/]+)\/?$/,
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function navigateTo(path) {
  window.location.assign(path);
}

function resumePdfFilename(title) {
  const filename = String(title || "resume")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${filename || "resume"}.pdf`;
}

function handleExpiredSession(error) {
  if (error instanceof ApiError && error.status === 401) {
    window.sessionStorage.removeItem(TOKEN_KEY);
    window.location.replace("/login");
    return true;
  }
  return false;
}

function LoadingState() {
  return (
    <main className="resume-page">
      <div className="resume-loading" role="status">
        <span className="resume-spinner" aria-hidden="true" />
        Loading your resume workspace
      </div>
    </main>
  );
}

function WorkspaceHeader({ backHref, backLabel = "Workspace" }) {
  return (
    <header className="resume-header">
      <a className="resume-brand" href="/dashboard" aria-label="VouchWay home">
        <span className="resume-brand-icon">V</span>
        <span>VouchWay<span className="resume-brand-period">.</span></span>
      </a>
      <a className="resume-back-link" href={backHref}>
        <span aria-hidden="true">←</span> {backLabel}
      </a>
    </header>
  );
}

function ResumeList({ token }) {
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const downloadLock = useRef(false);
  const [title, setTitle] = useState("");
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/resumes", { token })
      .then((result) => {
        if (active) setResumes(result.resumes || []);
      })
      .catch((requestError) => {
        if (!active || handleExpiredSession(requestError)) return;
        setError(requestError.message || "Could not load resumes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function createResume(event) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setCreateError("Enter a title for your resume.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const result = await apiRequest("/resumes", {
        method: "POST",
        token,
        body: { title: cleanTitle },
      });
      navigateTo(`/dashboard/resumes/${result.resume._id}`);
    } catch (requestError) {
      if (!handleExpiredSession(requestError)) {
        setCreateError(requestError.message || "Could not create resume.");
      }
    } finally {
      setCreating(false);
    }
  }

  async function deleteResume(resume) {
    if (!window.confirm(`Delete "${resume.title}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(resume._id);
    setNotice("");
    setError("");
    try {
      await apiRequest(`/resumes/${resume._id}`, {
        method: "DELETE",
        token,
      });
      setResumes((current) =>
        current.filter((entry) => entry._id !== resume._id),
      );
      setNotice("Resume deleted.");
    } catch (requestError) {
      if (!handleExpiredSession(requestError)) {
        setError(requestError.message || "Could not delete resume.");
      }
    } finally {
      setDeletingId("");
    }
  }

  async function downloadResume(resume) {
    if (downloadLock.current) return;
    downloadLock.current = true;
    setDownloadingId(resume._id);
    setError("");
    setNotice("");
    try {
      const blob = await apiBlob(
        `/resumes/${encodeURIComponent(resume._id)}/pdf`,
        { token },
      );
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      try {
        link.href = objectUrl;
        link.download = resumePdfFilename(resume.title);
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
      }
      setNotice("Your PDF download has started.");
    } catch (requestError) {
      if (!handleExpiredSession(requestError)) {
        setError(requestError.message || "Could not download this resume.");
      }
    } finally {
      downloadLock.current = false;
      setDownloadingId("");
    }
  }

  return (
    <main className="resume-page">
      <WorkspaceHeader backHref="/dashboard" backLabel="Dashboard" />
      <div className="resume-content">
        <div className="resume-page-heading">
          <div>
            <p className="resume-eyebrow">YOUR CAREER TOOLKIT</p>
            <h1>Resume workspace</h1>
            <p className="resume-page-intro">
              Create and manage tailored resumes for every opportunity.
            </p>
          </div>
          <a className="resume-primary-button" href="#create-resume">
            <span aria-hidden="true">＋</span> Create new resume
          </a>
        </div>

        {notice && <p className="resume-notice resume-notice--success" role="status">{notice}</p>}
        {error && <p className="resume-notice" role="alert">{error}</p>}

        <section className="resume-create-panel" id="create-resume">
          <div>
            <h2>Start a new resume</h2>
            <p>Give this version a name so it is easy to find later.</p>
          </div>
          <form className="resume-create-form" onSubmit={createResume}>
            <label className="sr-only" htmlFor="resume-title">Resume title</label>
            <input
              id="resume-title"
              className="resume-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Product designer — 2026"
              maxLength={120}
              required
            />
            <button className="resume-primary-button" type="submit" disabled={creating}>
              {creating ? "Creating…" : "Create resume"}
            </button>
          </form>
          {createError && <p className="resume-notice" role="alert">{createError}</p>}
        </section>

        <div className="resume-list-heading">
          <h2>Your resumes</h2>
          {!loading && <span>{resumes.length} {resumes.length === 1 ? "resume" : "resumes"}</span>}
          <a className="resume-secondary-button" href="/dashboard/fit-check">AI Fit Check</a>
        </div>
        {loading ? (
          <div className="resume-inline-loading" role="status">Loading resumes…</div>
        ) : resumes.length === 0 ? (
          <section className="resume-empty-state">
            <span className="resume-empty-icon" aria-hidden="true">▤</span>
            <h3>Your next opportunity starts here</h3>
            <p>Create your first resume to keep your experience, projects, and skills organized.</p>
            <a className="resume-primary-button" href="#resume-title">Create your first resume</a>
          </section>
        ) : (
          <section className="resume-card-grid" aria-label="Your resumes">
            {resumes.map((resume) => (
              <article className="resume-card" key={resume._id}>
                <div className="resume-card-top">
                  <span className="resume-document-icon" aria-hidden="true">▤</span>
                  <span className="resume-card-date">Updated {formattedDate(resume.updatedAt)}</span>
                </div>
                <h3>{resume.title}</h3>
                <p>Resume document</p>
                <div className="resume-card-actions">
                  <a
                    className="resume-primary-button resume-primary-button--small"
                    href={`/dashboard/resumes/${resume._id}`}
                  >
                    Open and edit <span aria-hidden="true">→</span>
                  </a>
                  <button
                    className="resume-download-button"
                    type="button"
                    disabled={Boolean(downloadingId)}
                    onClick={() => downloadResume(resume)}
                  >
                    {downloadingId === resume._id ? "Generating PDF…" : "Download PDF"}
                  </button>
                  <button
                    className="resume-delete-button"
                    type="button"
                    disabled={deletingId === resume._id}
                    onClick={() => deleteResume(resume)}
                  >
                    {deletingId === resume._id ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

function TextField({ field, value, onChange, id, disabled }) {
  const type = field.type === "date" ? "date" : field.type || "text";
  const fieldValue =
    field.type === "date"
      ? dateInputValue(value)
      : field.type === "checkbox"
        ? Boolean(value)
        : value ?? "";

  if (field.type === "checkbox") {
    return (
      <label className="resume-checkbox-field" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={fieldValue}
          onChange={(event) => onChange(event.target.checked)}
          disabled={disabled}
        />
        <span>{field.label}</span>
      </label>
    );
  }
  if (field.type === "textarea") {
    return (
      <textarea
        id={id}
        className="resume-textarea"
        value={fieldValue}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        maxLength={5000}
      />
    );
  }
  if (field.type === "select") {
    return (
      <select
        id={id}
        className="resume-input"
        value={fieldValue}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select type</option>
        {field.options.map((option) => <option key={option}>{option}</option>)}
      </select>
    );
  }
  return (
    <input
      id={id}
      className="resume-input"
      type={type}
      value={fieldValue}
      onChange={(event) => onChange(event.target.value)}
      placeholder={field.placeholder}
      required={field.required}
      maxLength={field.type === "date" ? undefined : 5000}
      disabled={disabled}
    />
  );
}

function RepeatableSection({ section, entries, onChange }) {
  const config = ENTRY_CONFIG[section];

  function updateEntry(index, fieldName, value) {
    onChange(
      entries.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [fieldName]: value } : entry,
      ),
    );
  }

  return (
    <div className="resume-section-body">
      {entries.length === 0 && (
        <p className="resume-section-hint">
          Add details here when you are ready. You can leave this section empty.
        </p>
      )}
      {entries.map((entry, index) => (
        <article className="resume-entry-card" key={entry._id || `${section}-${index}`}>
          <div className="resume-entry-heading">
            <h3>{config.title} {index + 1}</h3>
            <button
              className="resume-remove-button"
              type="button"
              onClick={() => onChange(entries.filter((_, entryIndex) => entryIndex !== index))}
            >
              Remove
            </button>
          </div>
          <div className="resume-form-grid">
            {config.fields.map((field) => {
              const isEndDate =
                field.name === "endDate" &&
                ((section === "education" && entry.currentlyStudying) ||
                  (section === "workExperience" && entry.currentlyWorking));
              const value =
                section === "projects" && field.name === "technologies"
                  ? Array.isArray(entry.technologies) ? entry.technologies.join(", ") : ""
                  : entry[field.name];
              return (
                <div
                  className={`resume-field${field.type === "textarea" ? " resume-field--wide" : ""}${field.type === "checkbox" ? " resume-field--check" : ""}`}
                  key={field.name}
                >
                  {field.type !== "checkbox" && <label htmlFor={`${section}-${index}-${field.name}`}>{field.label}</label>}
                  <TextField
                    id={`${section}-${index}-${field.name}`}
                    field={field}
                    value={value}
                    disabled={isEndDate}
                    onChange={(nextValue) => {
                      const normalizedValue =
                        section === "projects" && field.name === "technologies"
                          ? nextValue.split(",").map((item) => item.trim()).filter(Boolean)
                          : nextValue;
                      updateEntry(index, field.name, normalizedValue);
                    }}
                  />
                </div>
              );
            })}
          </div>
        </article>
      ))}
      <button
        className="resume-add-button"
        type="button"
        onClick={() => onChange([...entries, { ...config.empty }])}
      >
        <span aria-hidden="true">＋</span> Add {config.title.toLowerCase()}
      </button>
    </div>
  );
}

function SkillsEditor({ label, values, onChange }) {
  const [draft, setDraft] = useState("");

  function addSkills(event) {
    event.preventDefault();
    const additions = draft.split(",").map((skill) => skill.trim()).filter(Boolean);
    if (additions.length) {
      onChange([...new Set([...values, ...additions])]);
      setDraft("");
    }
  }

  return (
    <div className="resume-skill-group">
      <h3>{label}</h3>
      <div className="resume-skill-list">
        {values.map((skill, index) => (
          <span className="resume-skill-chip" key={`${skill}-${index}`}>
            {skill}
            <button
              type="button"
              onClick={() => onChange(values.filter((_, skillIndex) => skillIndex !== index))}
              aria-label={`Remove ${skill}`}
            >
              ×
            </button>
          </span>
        ))}
        {values.length === 0 && <span className="resume-muted">No items added yet.</span>}
      </div>
      <form className="resume-skill-form" onSubmit={addSkills}>
        <input
          className="resume-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Add ${label.toLowerCase()} (comma separated)`}
          aria-label={`Add ${label.toLowerCase()}`}
        />
        <button className="resume-secondary-button" type="submit" disabled={!draft.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}

function ResumeEditor({ token, resumeId }) {
  const [resume, setResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const allowNavigation = useRef(false);

  useEffect(() => {
    let active = true;
    apiRequest(`/resumes/${encodeURIComponent(resumeId)}`, { token })
      .then((result) => {
        if (active) setResume(result.resume);
      })
      .catch((requestError) => {
        if (!active || handleExpiredSession(requestError)) return;
        setError(requestError.message || "Could not load this resume.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resumeId, token]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warnBeforeLeave = (event) => {
      if (allowNavigation.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    return () => window.removeEventListener("beforeunload", warnBeforeLeave);
  }, [dirty]);

  const sectionCounts = useMemo(() => ({
    education: resume?.education?.length || 0,
    experience: resume?.workExperience?.length || 0,
    projects: resume?.projects?.length || 0,
    achievements: resume?.achievements?.length || 0,
  }), [resume]);

  function changeResume(updater) {
    setResume((current) => (typeof updater === "function" ? updater(current) : updater));
    setDirty(true);
    setSaved(false);
  }

  async function saveResume(event) {
    event.preventDefault();
    if (!resume || saving) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const { _id, createdAt, updatedAt, ...editableResume } = resume;
      const result = await apiRequest(`/resumes/${encodeURIComponent(resumeId)}`, {
        method: "PATCH",
        token,
        body: editableResume,
      });
      setResume(result.resume);
      setDirty(false);
      setSaved(true);
    } catch (requestError) {
      if (!handleExpiredSession(requestError)) {
        setError(requestError.message || "Could not save your changes.");
      }
    } finally {
      setSaving(false);
    }
  }

  function returnToWorkspace(event) {
    if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) {
      event.preventDefault();
      return;
    }
    allowNavigation.current = true;
  }

  if (loading) return <LoadingState />;
  if (!resume) {
    return (
      <main className="resume-page">
        <WorkspaceHeader backHref="/dashboard/resumes" />
        <div className="resume-content">
          <p className="resume-notice" role="alert">{error || "Resume not found."}</p>
          <a className="resume-secondary-button" href="/dashboard/resumes">Return to workspace</a>
        </div>
      </main>
    );
  }

  return (
    <main className="resume-page">
      <header className="resume-header">
        <a
          className="resume-brand"
          href="/dashboard"
          aria-label="VouchWay home"
          onClick={returnToWorkspace}
        >
          <span className="resume-brand-icon">V</span>
          <span>VouchWay<span className="resume-brand-period">.</span></span>
        </a>
        <a
          className="resume-back-link"
          href="/dashboard/resumes"
          onClick={returnToWorkspace}
        >
          <span aria-hidden="true">←</span> Workspace
        </a>
        <div className="resume-save-status" role="status">
          {saving ? "Saving…" : dirty ? "Unsaved changes" : saved ? "All changes saved" : "Up to date"}
        </div>
      </header>

      <div className="resume-editor-layout">
        <aside className="resume-editor-sidebar">
          <a href="/dashboard/resumes" onClick={returnToWorkspace} className="resume-sidebar-back">
            ← All resumes
          </a>
          <p className="resume-sidebar-caption">EDIT YOUR RESUME</p>
          <nav aria-label="Resume sections" className="resume-section-nav">
            {SECTION_LINKS.map(([id, label]) => (
              <a href={`#section-${id}`} key={id}>
                <span>{label}</span>
                {sectionCounts[id] !== undefined && sectionCounts[id] > 0 && (
                  <span className="resume-nav-count">{sectionCounts[id]}</span>
                )}
              </a>
            ))}
          </nav>
          <button
            className="resume-primary-button resume-save-button"
            type="submit"
            form="resume-editor-form"
            disabled={saving || !dirty}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </aside>

        <div className="resume-editor-main">
          <div className="resume-editor-heading">
            <p className="resume-eyebrow">RESUME EDITOR</p>
            <h1>Build your story</h1>
            <p>Bring together the details that show employers what you do best.</p>
          </div>
          {error && <p className="resume-notice" role="alert">{error}</p>}
          {saved && <p className="resume-notice resume-notice--success" role="status">Your resume has been saved.</p>}

          <form id="resume-editor-form" onSubmit={saveResume}>
            <section className="resume-editor-section" id="section-personal">
              <div className="resume-editor-section-heading">
                <span className="resume-section-number">01</span>
                <div>
                  <h2>Personal information</h2>
                  <p>How employers can get in touch with you.</p>
                </div>
              </div>
              <div className="resume-section-body">
                <div className="resume-field resume-field--title">
                  <label htmlFor="resume-document-title">Resume title</label>
                  <input
                    id="resume-document-title"
                    className="resume-input"
                    value={resume.title}
                    required
                    maxLength={120}
                    onChange={(event) => changeResume((current) => ({ ...current, title: event.target.value }))}
                  />
                </div>
                <div className="resume-form-grid">
                  {PERSONAL_FIELDS.map((field) => (
                    <div className="resume-field" key={field.name}>
                      <label htmlFor={`personal-${field.name}`}>{field.label}</label>
                      <input
                        id={`personal-${field.name}`}
                        className="resume-input"
                        type={field.type || "text"}
                        value={resume.personalInfo?.[field.name] || ""}
                        placeholder={field.placeholder}
                        maxLength={field.type === "url" ? 2048 : 254}
                        onChange={(event) =>
                          changeResume((current) => ({
                            ...current,
                            personalInfo: {
                              ...current.personalInfo,
                              [field.name]: event.target.value,
                            },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="resume-editor-section" id="section-summary">
              <div className="resume-editor-section-heading">
                <span className="resume-section-number">02</span>
                <div>
                  <h2>Professional summary</h2>
                  <p>A concise introduction to your experience and strengths.</p>
                </div>
              </div>
              <div className="resume-section-body">
                <div className="resume-field">
                  <label htmlFor="resume-summary">Summary</label>
                  <textarea
                    id="resume-summary"
                    className="resume-textarea"
                    rows={6}
                    maxLength={5000}
                    value={resume.summary || ""}
                    placeholder="Write a few sentences about your professional background, strengths, and goals."
                    onChange={(event) => changeResume((current) => ({ ...current, summary: event.target.value }))}
                  />
                </div>
              </div>
            </section>

            {[
              { id: "education", field: "education", number: "03" },
              { id: "experience", field: "workExperience", number: "04" },
              { id: "projects", field: "projects", number: "05" },
            ].map(({ id, field, number }) => (
              <section className="resume-editor-section" id={`section-${id}`} key={field}>
                <div className="resume-editor-section-heading">
                  <span className="resume-section-number">{number}</span>
                  <div>
                    <h2>{ENTRY_CONFIG[field].title}</h2>
                    <p>Add the entries most relevant to the opportunities you want.</p>
                  </div>
                </div>
                <RepeatableSection
                  section={field}
                  entries={resume[field] || []}
                  onChange={(entries) => changeResume((current) => ({ ...current, [field]: entries }))}
                />
              </section>
            ))}

            <section className="resume-editor-section" id="section-skills">
              <div className="resume-editor-section-heading">
                <span className="resume-section-number">06</span>
                <div>
                  <h2>Skills</h2>
                  <p>Keep your skills organized by category.</p>
                </div>
              </div>
              <div className="resume-section-body resume-skills-body">
                {[
                  ["languages", "Languages"],
                  ["frameworks", "Frameworks"],
                  ["tools", "Tools"],
                ].map(([field, label]) => (
                  <SkillsEditor
                    key={field}
                    label={label}
                    values={resume.skills?.[field] || []}
                    onChange={(values) =>
                      changeResume((current) => ({
                        ...current,
                        skills: { ...current.skills, [field]: values },
                      }))
                    }
                  />
                ))}
              </div>
            </section>

            <section className="resume-editor-section" id="section-achievements">
              <div className="resume-editor-section-heading">
                <span className="resume-section-number">07</span>
                <div>
                  <h2>Achievements</h2>
                  <p>Add the entries most relevant to the opportunities you want.</p>
                </div>
              </div>
              <RepeatableSection
                section="achievements"
                entries={resume.achievements || []}
                onChange={(entries) =>
                  changeResume((current) => ({ ...current, achievements: entries }))
                }
              />
            </section>

            <div className="resume-mobile-save">
              <button className="resume-primary-button" type="submit" disabled={saving || !dirty}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

export default function ResumeWorkspace() {
  const [token, setToken] = useState("");
  const [accessChecked, setAccessChecked] = useState(false);
  const [accessError, setAccessError] = useState("");
  const resumeId = currentResumeId();

  useEffect(() => {
    let active = true;
    const sessionToken = window.sessionStorage.getItem(TOKEN_KEY);
    if (!sessionToken) {
      window.location.replace("/login");
      return () => {
        active = false;
      };
    }
    apiRequest("/auth/me", { token: sessionToken })
      .then((result) => {
        if (!active) return;
        if (result?.user?.role !== "job_seeker") {
          setAccessError("Resume Workspace is available to job seekers.");
          return;
        }
        setToken(sessionToken);
      })
      .catch((requestError) => {
        if (!active || handleExpiredSession(requestError)) return;
        setAccessError(requestError.message || "Could not verify access.");
      })
      .finally(() => {
        if (active) setAccessChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!accessChecked) return <LoadingState />;
  if (accessError) {
    return (
      <main className="resume-page">
        <WorkspaceHeader backHref="/dashboard" backLabel="Dashboard" />
        <div className="resume-content">
          <p className="resume-notice" role="alert">{accessError}</p>
        </div>
      </main>
    );
  }
  return resumeId
    ? <ResumeEditor token={token} resumeId={resumeId} />
    : <ResumeList token={token} />;
}
