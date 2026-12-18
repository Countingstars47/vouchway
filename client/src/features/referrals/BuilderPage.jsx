import { useEffect, useMemo, useRef, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import {
  Avatar,
  countWords,
  formatBytes,
  formatDate,
  Icon,
  LIMITS,
  Notice,
  PacketPreview,
  ResumeThumb,
  todayInDhaka,
} from "./ui.jsx";

const STEPS = [
  { id: "referrer", label: "Referrer", hint: "Company and person" },
  { id: "job", label: "The job", hint: "Title, description, link" },
  { id: "you", label: "About you", hint: "Resume, project, start date" },
  { id: "answers", label: "Two answers", hint: "Up to 100 words each" },
  { id: "review", label: "Review & send", hint: "Check the packet" },
];

const EMPTY = {
  company: null,
  referrer: null,
  resume: null,
  jobTitle: "",
  jobDescription: "",
  jobLink: "",
  projectLink: "",
  earliestStartDate: "",
  whyThisJob: "",
  achievement: "",
};

// What still has to be filled in, and which step it is on (same rules as the server).
function missingItems(form) {
  return [
    [!form.company, "Choose a company", 0],
    [!form.referrer, "Choose a referrer", 0],
    [!form.jobTitle.trim(), "Add the job title", 1],
    [!form.jobDescription.trim(), "Add the job description", 1],
    [!form.resume, "Upload your resume PDF", 2],
    [!form.projectLink.trim(), "Add a project link", 2],
    [!form.earliestStartDate, "Pick your earliest start date", 2],
    [!form.whyThisJob.trim(), "Answer “Why this job?”", 3],
    [!form.achievement.trim(), "Answer “One achievement that fits this job”", 3],
  ]
    .filter(([missing]) => missing)
    .map(([, label, step]) => ({ label, step }));
}

const payload = (form) => ({
  company: form.company?._id || null,
  referrer: form.referrer?._id || null,
  resume: form.resume?._id || null,
  jobTitle: form.jobTitle,
  jobDescription: form.jobDescription,
  jobLink: form.jobLink.trim(),
  projectLink: form.projectLink.trim(),
  earliestStartDate: form.earliestStartDate,
  whyThisJob: form.whyThisJob,
  achievement: form.achievement,
});

const fromRequest = (request) => ({
  ...EMPTY,
  ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, request[key] ?? EMPTY[key]])),
});

const looksLikeLink = (value) => !value.trim() || /^https?:\/\/[^\s/]+\.[^\s]+/i.test(value.trim());

function Field({ label, optional, hint, error, counter, children, htmlFor }) {
  return (
    <div className={`rr-field ${error ? "has-error" : ""}`}>
      <div className="rr-field-head">
        <label htmlFor={htmlFor}>
          {label} {optional && <span className="rr-optional">optional</span>}
        </label>
        {counter}
      </div>
      {children}
      {error ? <p className="rr-field-error">{error}</p> : hint && <p className="rr-field-hint">{hint}</p>}
    </div>
  );
}

function Counter({ value, max, unit = "" }) {
  const over = value > max;
  const near = !over && value > max * 0.9;
  return (
    <span className={`rr-counter ${over ? "is-over" : near ? "is-near" : ""}`} aria-live="polite">
      {value} / {max}
      {unit && ` ${unit}`}
    </span>
  );
}

// /referrals/new and /referrals/:id/edit
export default function BuilderPage({ user, id: initialId }) {
  const [id, setId] = useState(initialId || null);
  const [form, setForm] = useState(EMPTY);
  const [saved, setSaved] = useState(JSON.stringify(payload(EMPTY)));
  const [savedAt, setSavedAt] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialId));
  const [step, setStep] = useState(0);
  const [companies, setCompanies] = useState(null);
  const [limits, setLimits] = useState(null);
  const [companySearch, setCompanySearch] = useState("");
  const [referrers, setReferrers] = useState(null);
  const [busyReferrers, setBusyReferrers] = useState([]); // ids of referrers full for this month (hidden)
  const [resumes, setResumes] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [touched, setTouched] = useState({});
  const fileInput = useRef(null);
  const headingRef = useRef(null);
  const copied = new URLSearchParams(window.location.search).get("copied") === "1";

  const dirty = JSON.stringify(payload(form)) !== saved;
  const missing = useMemo(() => missingItems(form), [form]);
  const today = todayInDhaka();
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const touch = (key) => setTouched((current) => ({ ...current, [key]: true }));

  // Load the draft (when editing), the companies and the seeker's earlier resumes.
  useEffect(() => {
    let active = true;
    referralApi
      .companies()
      .then((result) => {
        if (!active) return;
        setCompanies(result.companies);
        setLimits(result.limits);
      })
      .catch((reason) => active && setError(reason.message));
    referralApi
      .resumes()
      .then((result) => active && setResumes(result.resumes))
      .catch(() => {});
    if (initialId) {
      referralApi
        .get(initialId)
        .then(({ request }) => {
          if (!active) return;
          if (request.status !== "draft") {
            window.location.replace(`/referrals/${request._id}`);
            return;
          }
          const next = fromRequest(request);
          setForm(next);
          setSaved(JSON.stringify(payload(next)));
          setSavedAt(new Date(request.updatedAt));
          setLoading(false);
        })
        .catch((reason) => {
          if (!active) return;
          setError(reason.status === 404 ? "This request does not exist or is not yours." : reason.message);
          setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [initialId]);

  // Opened from a mock interview scorecard (?company=&referrer=): start with that referrer chosen, once.
  const prefill = useRef(initialId ? {} : Object.fromEntries(new URLSearchParams(window.location.search)));
  useEffect(() => {
    const wanted = prefill.current.company;
    if (!wanted || !companies) return;
    prefill.current.company = null;
    const company = companies.find((item) => item._id === wanted);
    if (company) setForm((current) => (current.company ? current : { ...current, company }));
  }, [companies]);
  useEffect(() => {
    const wanted = prefill.current.referrer;
    if (!wanted || !referrers) return;
    prefill.current.referrer = null;
    const referrer = referrers.find((item) => item._id === wanted);
    if (referrer) setForm((current) => (current.referrer ? current : { ...current, referrer }));
  }, [referrers]);

  // Referrers of the chosen company.
  const companyId = form.company?._id;
  useEffect(() => {
    if (!companyId) {
      setReferrers(null);
      return undefined;
    }
    let active = true;
    setReferrers(null);
    referralApi
      .referrers(companyId)
      .then((result) => {
        if (!active) return;
        setReferrers(result.referrers);
        setBusyReferrers(result.busyReferrerIds || []);
      })
      .catch((reason) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [companyId]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async () => {
    const body = payload(form);
    if (id && JSON.stringify(body) === saved) return id;
    const result = id ? await referralApi.update(id, body) : await referralApi.create(body);
    const next = fromRequest(result.request);
    setForm(next);
    setSaved(JSON.stringify(payload(next)));
    setSavedAt(new Date());
    if (!id) {
      setId(result.request._id);
      window.history.replaceState(null, "", `/referrals/${result.request._id}/edit`);
    }
    return result.request._id;
  };

  const go = async (target) => {
    setError("");
    const hasContent = JSON.stringify(payload(form)) !== JSON.stringify(payload(EMPTY));
    if (dirty && hasContent) {
      setBusy("save");
      try {
        await save();
      } catch (reason) {
        setError(reason.message);
        setBusy("");
        return;
      }
      setBusy("");
    }
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  };

  const saveDraft = async () => {
    setBusy("save");
    setError("");
    try {
      await save();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy("");
    }
  };

  const send = async () => {
    setBusy("send");
    setError("");
    try {
      const requestId = await save();
      await referralApi.send(requestId);
      setSaved(JSON.stringify(payload(form)));
      window.location.assign(`/referrals/${requestId}?sent=1`);
    } catch (reason) {
      setError(reason.message);
      setBusy("");
    }
  };

  const chooseCompany = (company) => {
    if (form.company?._id === company._id) return;
    setForm((current) => ({ ...current, company, referrer: null }));
  };

  const uploadFile = async (file) => {
    if (!file) return;
    setError("");
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      setError("Your resume must be a PDF file.");
      return;
    }
    if (file.size > LIMITS.resumeBytes) {
      setError(`That file is ${formatBytes(file.size)}, over the 2 MB limit. Try exporting a smaller PDF.`);
      return;
    }
    setUploading(true);
    try {
      const { resume } = await referralApi.uploadResume(file);
      setResumes((current) => [resume, ...current.filter((item) => item._id !== resume._id)]);
      set("resume", resume);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const shownCompanies = (companies || []).filter((company) =>
    company.name.toLowerCase().includes(companySearch.trim().toLowerCase()),
  );
  const chosenCompany = companies?.find((company) => company._id === form.company?._id);
  const waitingHere = Boolean(chosenCompany?.hasWaitingRequest);
  // The draft's referrer isn't listed any more: full for this month, or no longer a verified referrer here.
  const referrerGone = Boolean(form.referrer && referrers && !referrers.some((person) => person._id === form.referrer._id));
  const referrerFull = referrerGone && busyReferrers.includes(form.referrer._id);
  const limitReached = limits && limits.waiting >= limits.maxWaiting;
  const pastDate = form.earliestStartDate && form.earliestStartDate < today;
  const whyWords = countWords(form.whyThisJob);
  const achievementWords = countWords(form.achievement);
  const tooLong = whyWords > LIMITS.answerWords || achievementWords > LIMITS.answerWords;
  const badLinks = !looksLikeLink(form.jobLink) || !looksLikeLink(form.projectLink);
  const blockers = [
    limitReached && `You already have ${limits.maxWaiting} requests waiting for an answer. You can send this once one is answered.`,
    waitingHere && `You already have a request waiting at ${form.company?.name}. Only 1 waiting request per company is allowed.`,
    referrerGone &&
      (referrerFull
        ? `${form.referrer?.fullName} isn’t taking more requests this month. Choose another referrer.`
        : `${form.referrer?.fullName} is no longer a verified referrer at ${form.company?.name}. Choose another referrer.`),
    pastDate && "Your earliest start date is in the past.",
    tooLong && "One of your answers is over 100 words.",
    badLinks && "A link is not a full web address (it should start with https://).",
  ].filter(Boolean);
  const canSend = missing.length === 0 && blockers.length === 0;
  const current = STEPS[step];

  if (loading) {
    return (
      <PageShell user={user}>
        <div className="rr-page">
          <div className="rr-skeleton" aria-label="Loading" />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell user={user}>
      <div className="rr-page rr-builder">
        <div className="rr-builder-top">
          <a className="rr-back" href="/referrals">
            <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> All requests
          </a>
          <span className={`rr-save-state ${dirty ? "is-dirty" : ""}`}>
            {busy === "save" ? "Saving…" : dirty ? "Unsaved changes" : savedAt ? `Draft saved ${savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "New draft"}
          </span>
        </div>

        {copied && step === 0 && (
          <Notice tone="info">This is a copy of an earlier request. Change the company, referrer or job, then send it.</Notice>
        )}

        <div className={`rr-builder-grid ${current.id === "review" ? "is-review" : ""}`}>
          <nav className="rr-steps" aria-label="Steps">
            <ol>
              {STEPS.map((item, index) => {
                const done = index < STEPS.length - 1 && !missing.some((entry) => entry.step === index);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`rr-step ${index === step ? "is-current" : ""} ${done ? "is-done" : ""}`}
                      aria-current={index === step ? "step" : undefined}
                      onClick={() => go(index)}
                      disabled={Boolean(busy)}
                    >
                      <span className="rr-step-dot">{done && index !== step ? <Icon name="check" className="rr-icon rr-icon--tiny" /> : index + 1}</span>
                      <span className="rr-step-text">
                        <strong>{item.label}</strong>
                        <small>{item.hint}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <section className="rr-panel" aria-labelledby="rr-step-heading">
            <header className="rr-panel-head">
              <p className="rr-eyebrow">
                Step {step + 1} of {STEPS.length}
              </p>
              <h1 id="rr-step-heading" ref={headingRef} tabIndex={-1}>
                {
                  [
                    "Who should refer you?",
                    "Which job is it for?",
                    "Show who you are",
                    "Two short answers",
                    "Check it, then send",
                  ][step]
                }
              </h1>
            </header>

            <Notice onClose={() => setError("")}>{error}</Notice>

            {current.id === "referrer" && (
              <div className="rr-stack">
                <div className="rr-field">
                  <div className="rr-field-head">
                    <label htmlFor="rr-company-search">Company</label>
                    {limits && (
                      <span className="rr-field-note">
                        {limits.waiting} of {limits.maxWaiting} waiting
                      </span>
                    )}
                  </div>
                  <div className="rr-search">
                    <Icon name="search" className="rr-icon rr-icon--small" />
                    <input
                      id="rr-company-search"
                      type="search"
                      placeholder="Search companies"
                      value={companySearch}
                      onChange={(event) => setCompanySearch(event.target.value)}
                    />
                  </div>
                  {!companies && <div className="rr-skeleton rr-skeleton--short" />}
                  <div className="rr-company-grid" role="radiogroup" aria-label="Company">
                    {shownCompanies.map((company) => {
                      const selected = form.company?._id === company._id;
                      const none = company.referrerCount === 0;
                      const allBusy = none && company.busyReferrerCount > 0;
                      return (
                        <button
                          key={company._id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`rr-company ${selected ? "is-selected" : ""}`}
                          disabled={none && !selected}
                          onClick={() => chooseCompany(company)}
                        >
                          <span className="rr-company-mark" aria-hidden="true">
                            {company.name[0]}
                          </span>
                          <span className="rr-company-text">
                            <strong>{company.name}</strong>
                            <small>
                              {allBusy
                                ? "Referrers are full this month"
                                : none
                                ? "No verified referrers yet"
                                : `${company.referrerCount} verified referrer${company.referrerCount === 1 ? "" : "s"}`}
                            </small>
                            {company.hasWaitingRequest && <small className="rr-company-warn">You have a request waiting here</small>}
                          </span>
                        </button>
                      );
                    })}
                    {companies && shownCompanies.length === 0 && <p className="rr-muted">No company matches “{companySearch}”.</p>}
                  </div>
                </div>

                {form.company && (
                  <div className="rr-field">
                    <div className="rr-field-head">
                      <span className="rr-label">Referrer at {form.company.name}</span>
                    </div>
                    {waitingHere && (
                      <Notice tone="info">
                        You already have a request waiting at {form.company.name}. You can prepare this one as a draft and send it after
                        that one is answered.
                      </Notice>
                    )}
                    {!referrers && <div className="rr-skeleton rr-skeleton--short" />}
                    {referrerGone && (
                      <Notice tone="info">
                        {referrerFull
                          ? `${form.referrer.fullName} isn’t taking more requests this month. Choose another referrer, or keep this draft and send it next month.`
                          : `${form.referrer.fullName} is no longer a verified referrer here. Choose another referrer.`}
                      </Notice>
                    )}
                    {referrers && referrers.length === 0 && (
                      <p className="rr-muted">
                        {busyReferrers.length > 0
                          ? `The referrers at ${form.company.name} have had all the requests they can take this month. Try again next month.`
                          : "This company has no verified referrers right now."}
                      </p>
                    )}
                    {referrers && referrers.length > 0 && busyReferrers.length > 0 && (
                      <p className="rr-muted rr-small">
                        {busyReferrers.length} more referrer{busyReferrers.length === 1 ? " is" : "s are"} full for this month and hidden.
                      </p>
                    )}
                    <div className="rr-referrer-grid" role="radiogroup" aria-label="Referrer">
                      {referrers?.map((referrer) => {
                        const selected = form.referrer?._id === referrer._id;
                        return (
                          <button
                            key={referrer._id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`rr-referrer ${selected ? "is-selected" : ""}`}
                            onClick={() => set("referrer", referrer)}
                          >
                            <Avatar name={referrer.fullName} />
                            <span className="rr-referrer-text">
                              <strong>{referrer.fullName}</strong>
                              <span>{referrer.jobTitle || "Employee"}</span>
                              {referrer.team && <span className="rr-referrer-team">{referrer.team} team</span>}
                              <span className="rr-verified-tag">
                                <Icon name="shield" className="rr-icon rr-icon--tiny" /> Verified employee
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {current.id === "job" && (
              <div className="rr-stack">
                <Field
                  label="Job title"
                  htmlFor="rr-job-title"
                  counter={<Counter value={form.jobTitle.length} max={LIMITS.jobTitleMax} />}
                  error={form.jobTitle.length > LIMITS.jobTitleMax ? "Keep the title to 120 characters." : ""}
                >
                  <input
                    id="rr-job-title"
                    className="rr-input"
                    value={form.jobTitle}
                    maxLength={LIMITS.jobTitleMax + 20}
                    placeholder="e.g. Junior Backend Engineer"
                    onChange={(event) => set("jobTitle", event.target.value)}
                  />
                </Field>
                <Field
                  label="Job description"
                  htmlFor="rr-job-description"
                  hint="Paste the description from the job post, so the referrer knows exactly which role this is."
                  counter={<Counter value={form.jobDescription.length} max={LIMITS.jobDescriptionMax} />}
                  error={form.jobDescription.length > LIMITS.jobDescriptionMax ? "Keep the description to 5,000 characters." : ""}
                >
                  <textarea
                    id="rr-job-description"
                    className="rr-input rr-textarea rr-textarea--tall"
                    value={form.jobDescription}
                    onChange={(event) => set("jobDescription", event.target.value)}
                  />
                </Field>
                <Field
                  label="Job link"
                  optional
                  htmlFor="rr-job-link"
                  hint="The job post on the company site or LinkedIn."
                  error={touched.jobLink && !looksLikeLink(form.jobLink) ? "Use the full address, starting with https://" : ""}
                >
                  <input
                    id="rr-job-link"
                    className="rr-input"
                    type="url"
                    inputMode="url"
                    value={form.jobLink}
                    placeholder="https://"
                    onBlur={() => touch("jobLink")}
                    onChange={(event) => set("jobLink", event.target.value)}
                  />
                </Field>
              </div>
            )}

            {current.id === "you" && (
              <div className="rr-stack">
                <div className="rr-field">
                  <div className="rr-field-head">
                    <span className="rr-label">Resume</span>
                    <span className="rr-field-note">PDF, up to 2 MB</span>
                  </div>
                  {form.resume ? (
                    <div className="rr-resume-chosen">
                      <ResumeThumb resume={form.resume} large />
                      <button type="button" className="rr-text-button" onClick={() => set("resume", null)}>
                        Use a different resume
                      </button>
                    </div>
                  ) : (
                    <>
                      <label
                        className={`rr-drop ${dragging ? "is-dragging" : ""} ${uploading ? "is-busy" : ""}`}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(event) => {
                          event.preventDefault();
                          setDragging(false);
                          uploadFile(event.dataTransfer.files?.[0]);
                        }}
                      >
                        <input
                          ref={fileInput}
                          type="file"
                          accept="application/pdf,.pdf"
                          className="rr-sr-only"
                          disabled={uploading}
                          onChange={(event) => uploadFile(event.target.files?.[0])}
                        />
                        <Icon name="upload" className="rr-icon rr-icon--large" />
                        <strong>{uploading ? "Uploading…" : "Drop your resume PDF here, or choose a file"}</strong>
                        <span>A PDF downloaded from the Resume Workspace works well.</span>
                      </label>
                      {resumes.length > 0 && (
                        <div className="rr-recent">
                          <p className="rr-label">Or use one you uploaded before</p>
                          <ul>
                            {resumes.slice(0, 4).map((resume) => (
                              <li key={resume._id}>
                                <button type="button" className="rr-recent-item" onClick={() => set("resume", resume)}>
                                  <Icon name="file" className="rr-icon rr-icon--small" />
                                  <span>{resume.originalName}</span>
                                  <small>{formatDate(resume.createdAt, false)}</small>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <Field
                  label="Project link"
                  htmlFor="rr-project-link"
                  hint="One project that shows your skills for this job: GitHub, a live demo or your showcase."
                  error={touched.projectLink && !looksLikeLink(form.projectLink) ? "Use the full address, starting with https://" : ""}
                >
                  <input
                    id="rr-project-link"
                    className="rr-input"
                    type="url"
                    inputMode="url"
                    value={form.projectLink}
                    placeholder="https://github.com/you/project"
                    onBlur={() => touch("projectLink")}
                    onChange={(event) => set("projectLink", event.target.value)}
                  />
                </Field>
                <Field
                  label="Earliest date you can join"
                  htmlFor="rr-start"
                  error={pastDate ? "This date is in the past." : ""}
                >
                  <input
                    id="rr-start"
                    className="rr-input rr-input--date"
                    type="date"
                    min={today}
                    value={form.earliestStartDate}
                    onChange={(event) => set("earliestStartDate", event.target.value)}
                  />
                </Field>
              </div>
            )}

            {current.id === "answers" && (
              <div className="rr-stack">
                <p className="rr-muted">Short and specific works best. Referrers read many of these; 2–4 sentences is plenty.</p>
                <Field
                  label="Why this job?"
                  htmlFor="rr-why"
                  counter={<Counter value={whyWords} max={LIMITS.answerWords} unit="words" />}
                  error={whyWords > LIMITS.answerWords ? `Cut ${whyWords - LIMITS.answerWords} word${whyWords - LIMITS.answerWords === 1 ? "" : "s"}.` : ""}
                >
                  <textarea
                    id="rr-why"
                    className="rr-input rr-textarea"
                    value={form.whyThisJob}
                    placeholder="What draws you to this role and team?"
                    onChange={(event) => set("whyThisJob", event.target.value)}
                  />
                </Field>
                <Field
                  label="One achievement that fits this job"
                  htmlFor="rr-achievement"
                  counter={<Counter value={achievementWords} max={LIMITS.answerWords} unit="words" />}
                  error={
                    achievementWords > LIMITS.answerWords
                      ? `Cut ${achievementWords - LIMITS.answerWords} word${achievementWords - LIMITS.answerWords === 1 ? "" : "s"}.`
                      : ""
                  }
                >
                  <textarea
                    id="rr-achievement"
                    className="rr-input rr-textarea"
                    value={form.achievement}
                    placeholder="Something you built or improved, with a number if you have one."
                    onChange={(event) => set("achievement", event.target.value)}
                  />
                </Field>
              </div>
            )}

            {current.id === "review" && (
              <div className="rr-stack">
                {missing.length > 0 || blockers.length > 0 ? (
                  <div className="rr-checklist">
                    <p className="rr-label">Before you can send</p>
                    <ul>
                      {missing.map((item) => (
                        <li key={item.label}>
                          <button type="button" className="rr-check-item" onClick={() => go(item.step)}>
                            <span className="rr-check-box" aria-hidden="true" />
                            {item.label}
                            <Icon name="arrowRight" className="rr-icon rr-icon--tiny" />
                          </button>
                        </li>
                      ))}
                      {blockers.map((text) => (
                        <li key={text} className="rr-check-block">
                          <Icon name="alert" className="rr-icon rr-icon--small" /> {text}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <Notice tone="info">
                    Everything is filled in. {form.referrer?.fullName} will get an email when you send it.
                  </Notice>
                )}
                <PacketPreview request={form} seekerName={user.fullName} />
              </div>
            )}

            <footer className="rr-panel-foot">
              {step > 0 ? (
                <button type="button" className="rr-button" onClick={() => go(step - 1)} disabled={Boolean(busy)}>
                  <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> Back
                </button>
              ) : (
                <span />
              )}
              <div className="rr-foot-right">
                <button type="button" className="rr-button rr-button--quiet" onClick={saveDraft} disabled={Boolean(busy) || (!dirty && Boolean(id))}>
                  {busy === "save" ? "Saving…" : "Save draft"}
                </button>
                {current.id === "review" ? (
                  <button type="button" className="rr-button rr-button--primary" onClick={send} disabled={!canSend || Boolean(busy)}>
                    <Icon name="send" className="rr-icon rr-icon--small" /> {busy === "send" ? "Sending…" : "Send request"}
                  </button>
                ) : (
                  <button type="button" className="rr-button rr-button--primary" onClick={() => go(step + 1)} disabled={Boolean(busy)}>
                    Next <Icon name="arrowRight" className="rr-icon rr-icon--small" />
                  </button>
                )}
              </div>
            </footer>
          </section>

          {current.id !== "review" && (
            <aside className="rr-side" aria-label="Live preview">
              <p className="rr-side-title">
                <Icon name="mail" className="rr-icon rr-icon--small" /> What {form.referrer?.fullName.split(" ")[0] || "the referrer"} will see
              </p>
              <PacketPreview request={form} seekerName={user.fullName} compact />
              <p className="rr-side-foot">
                {missing.length === 0 ? "Ready to send." : `${missing.length} thing${missing.length === 1 ? "" : "s"} left to fill in.`}
              </p>
            </aside>
          )}
        </div>
      </div>
    </PageShell>
  );
}
