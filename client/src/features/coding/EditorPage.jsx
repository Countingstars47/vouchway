import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { authRequest } from "../../common/session.js";
import { problemApi } from "./api.js";
import ProblemView from "./ProblemView.jsx";
import { Icon, Notice, errorText } from "./ui.jsx";

// Mirrors the server limits (server/src/features/coding/constants.js).
const LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 20,
  descriptionMax: 10000,
  topicsMax: 5,
  samplesMax: 2,
  hiddenTestsMax: 10,
  sampleTextMax: 2000,
  hiddenTextMax: 20000,
};
const DIFFICULTIES = ["Easy", "Medium", "Hard"];

const STARTER = `Describe the task in a few sentences.

### Input
- What each line of the input contains

### Output
- What to print`;

const emptyCase = () => ({ input: "", output: "", explanation: "" });

function blankForm() {
  return {
    title: "",
    difficulty: "Easy",
    timeLimit: 2,
    topics: [],
    description: STARTER,
    samples: [emptyCase()],
    hiddenTests: [emptyCase(), emptyCase(), emptyCase()],
  };
}

function formFromProblem(problem) {
  return {
    title: problem.title,
    difficulty: problem.difficulty,
    timeLimit: problem.timeLimit,
    topics: problem.topics,
    description: problem.description,
    samples: problem.samples.map((sample) => ({ explanation: "", ...sample })),
    hiddenTests: problem.hiddenTests.map((test) => ({ ...test, explanation: "" })),
  };
}

// What still needs doing, in plain words. Drives the checklist and the publish button.
function checklist(form) {
  const description = form.description.trim();
  return [
    { key: "title", label: "Title", done: form.title.trim().length >= LIMITS.titleMin, hint: "At least 3 characters." },
    { key: "statement", label: "Statement", done: description.length >= LIMITS.descriptionMin && description !== STARTER, hint: "Replace the starter text with your problem." },
    { key: "topics", label: "Topics", done: form.topics.length > 0, hint: "Choose at least one topic." },
    { key: "samples", label: "Examples", done: form.samples.every((sample) => sample.output.trim()), hint: "Every example needs an expected output." },
    { key: "hidden", label: "Hidden tests", done: form.hiddenTests.length > 0 && form.hiddenTests.every((test) => test.output.trim()), hint: "Every hidden test needs an expected output." },
  ];
}

// A textarea that grows with its content (2 to 10 lines).
function CodeArea({ value, onChange, label, maxLength, placeholder }) {
  const rows = Math.min(10, Math.max(2, value.split("\n").length));
  return (
    <textarea
      className="pe-code"
      rows={rows}
      maxLength={maxLength}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Section({ number, title, hint, done, children, aside }) {
  return (
    <section className="pe-section">
      <div className="pe-section-head">
        <span className={`pe-step${done ? " pe-step--done" : ""}`} aria-hidden="true">
          {done ? <Icon name="check" className="pb-icon pb-icon--small" /> : number}
        </span>
        <div className="pe-section-title">
          <h2>{title}</h2>
          {hint && <p>{hint}</p>}
        </div>
        {aside}
      </div>
      <div className="pe-section-body">{children}</div>
    </section>
  );
}

export default function EditorPage({ user, slug }) {
  const editing = Boolean(slug);
  const [form, setForm] = useState(editing ? null : blankForm());
  const [problemId, setProblemId] = useState("");
  const [topics, setTopics] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [companyName, setCompanyName] = useState("");

  const approved = user.role === "referrer" && user.verificationStatus === "approved";

  useEffect(() => {
    problemApi.meta().then((data) => setTopics(data.topics)).catch(() => {});
    authRequest("/users/me")
      .then((data) => setCompanyName(data.profile?.company?.name || ""))
      .catch(() => {});
    if (!editing) return;
    problemApi
      .get(slug)
      .then(({ problem }) => {
        if (!problem.isOwner) {
          setBlocked("You can only edit problems you shared.");
          return;
        }
        setProblemId(problem._id);
        setForm(formFromProblem(problem));
      })
      .catch((requestError) => setBlocked(errorText(requestError, "Could not load this problem.")));
  }, [editing, slug]);

  const backHref = editing ? `/problems/${slug}` : "/problems";

  if (!approved || blocked) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <div className="pb-panel pb-empty">
            <h2>{blocked ? "Can't edit this problem" : "Only verified referrers can share problems"}</h2>
            <p>{blocked || "Once an admin verifies your referrer account, you can add problems here."}</p>
            <a className="pb-btn pb-btn--primary" href="/problems">Back to the Problem Bank</a>
          </div>
        </div>
      </PageShell>
    );
  }
  if (!form) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <div className="pb-skeleton pb-skeleton--title" />
          <div className="pb-skeleton pb-skeleton--block" />
        </div>
      </PageShell>
    );
  }

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));
  const updateCase = (key, index, changes) =>
    setForm((current) => ({
      ...current,
      [key]: current[key].map((item, i) => (i === index ? { ...item, ...changes } : item)),
    }));
  const removeCase = (key, index) =>
    setForm((current) => ({ ...current, [key]: current[key].filter((_item, i) => i !== index) }));
  const addCase = (key) => setForm((current) => ({ ...current, [key]: [...current[key], emptyCase()] }));
  const toggleTopic = (topic) => {
    if (form.topics.includes(topic)) update({ topics: form.topics.filter((item) => item !== topic) });
    else if (form.topics.length < LIMITS.topicsMax) update({ topics: [...form.topics, topic] });
  };

  const checks = checklist(form);
  const ready = checks.every((check) => check.done);
  const doneCount = checks.filter((check) => check.done).length;
  const isDone = (key) => checks.find((check) => check.key === key).done;

  async function handleSubmit(event) {
    event.preventDefault();
    setAttempted(true);
    const missing = checks.find((check) => !check.done);
    if (missing) {
      setError(`${missing.label}: ${missing.hint}`);
      return;
    }
    setError("");
    setSaving(true);
    try {
      const body = {
        title: form.title,
        difficulty: form.difficulty,
        timeLimit: Number(form.timeLimit),
        topics: form.topics,
        description: form.description,
        samples: form.samples.map(({ input, output, explanation }) => ({ input, output, explanation })),
        hiddenTests: form.hiddenTests.map(({ input, output }) => ({ input, output })),
      };
      const result = editing ? await problemApi.update(problemId, body) : await problemApi.create(body);
      window.location.assign(`/problems/${result.problem.slug}`);
    } catch (requestError) {
      setError(errorText(requestError, "Could not save the problem."));
      setSaving(false);
    }
  }

  // The preview shows exactly what job seekers will see, with this referrer as the author.
  const previewProblem = {
    ...form,
    author: { fullName: user.fullName, verified: true },
    company: companyName ? { name: companyName } : null,
  };

  return (
    <PageShell user={user}>
      <form className="pb-page pe" onSubmit={handleSubmit} noValidate>
        <div className="pe-bar">
          <div className="pe-bar-title">
            <nav className="pb-crumbs" aria-label="Breadcrumb">
              <a href="/problems">Problem Bank</a>
              <span aria-hidden="true">/</span>
              {editing && (
                <>
                  <a href={backHref}>{form.title || slug}</a>
                  <span aria-hidden="true">/</span>
                </>
              )}
              <span aria-current="page">{editing ? "Edit" : "New problem"}</span>
            </nav>
            <h1>{editing ? "Edit problem" : "Share a problem"}</h1>
          </div>
          <div className="pe-bar-actions">
            <span className={`pe-progress${ready ? " pe-progress--ready" : ""}`}>
              {ready ? "Ready to publish" : `${doneCount} of ${checks.length} done`}
            </span>
            <button type="button" className="pb-btn pe-preview-toggle" onClick={() => setShowPreview((open) => !open)}>
              {showPreview ? "Back to form" : "Preview"}
            </button>
            <a className="pb-btn" href={backHref}>Cancel</a>
            <button className="pb-btn pb-btn--primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Publish"}
            </button>
          </div>
        </div>

        <Notice>{error}</Notice>

        <div className={`pe-layout${showPreview ? " pe-layout--preview" : ""}`}>
          <div className="pe-form">
            <Section number="1" title="Basics" done={isDone("title") && isDone("topics")}>
              <label className="pe-field">
                <span>Title</span>
                <input
                  className={`pe-input${attempted && !isDone("title") ? " pe-input--invalid" : ""}`}
                  maxLength={LIMITS.titleMax}
                  placeholder="e.g. Longest Unique Substring"
                  value={form.title}
                  onChange={(event) => update({ title: event.target.value })}
                />
              </label>
              <div className="pe-inline">
                <div className="pe-field">
                  <span>Difficulty</span>
                  <div className="pe-segmented" role="radiogroup" aria-label="Difficulty">
                    {DIFFICULTIES.map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={form.difficulty === value}
                        className={`pe-segment pe-segment--${value.toLowerCase()}${form.difficulty === value ? " pe-segment--on" : ""}`}
                        onClick={() => update({ difficulty: value })}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="pe-field">
                  <span>Time limit</span>
                  <div className="pe-segmented" role="radiogroup" aria-label="Time limit in seconds">
                    {[1, 2, 3, 4, 5].map((seconds) => (
                      <button
                        key={seconds}
                        type="button"
                        role="radio"
                        aria-checked={form.timeLimit === seconds}
                        className={`pe-segment${form.timeLimit === seconds ? " pe-segment--on" : ""}`}
                        onClick={() => update({ timeLimit: seconds })}
                      >
                        {seconds}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="pe-field">
                <span>
                  Topics <em className="pe-count">{form.topics.length}/{LIMITS.topicsMax}</em>
                </span>
                <div className={`pe-topics${attempted && !isDone("topics") ? " pe-topics--invalid" : ""}`}>
                  {topics.map((topic) => {
                    const on = form.topics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        aria-pressed={on}
                        disabled={!on && form.topics.length >= LIMITS.topicsMax}
                        className={`pe-topic${on ? " pe-topic--on" : ""}`}
                        onClick={() => toggleTopic(topic)}
                      >
                        {on && <Icon name="check" className="pb-icon pb-icon--tiny" />}
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Section>

            <Section
              number="2"
              title="Statement"
              hint="Markdown: ### heading, **bold**, `code`, - lists, ``` code blocks. 10^5 becomes a superscript."
              done={isDone("statement")}
            >
              <textarea
                className={`pe-code pe-statement${attempted && !isDone("statement") ? " pe-input--invalid" : ""}`}
                rows={14}
                maxLength={LIMITS.descriptionMax}
                value={form.description}
                aria-label="Problem statement"
                onChange={(event) => update({ description: event.target.value })}
              />
              <span className="pe-meter">{form.description.length.toLocaleString()} / {LIMITS.descriptionMax.toLocaleString()}</span>
            </Section>

            <Section
              number="3"
              title="Examples"
              hint="Shown to everyone. Add one or two."
              done={isDone("samples")}
              aside={<em className="pe-count">{form.samples.length}/{LIMITS.samplesMax}</em>}
            >
              {form.samples.map((sample, index) => (
                <div key={index} className="pe-case">
                  <div className="pe-case-head">
                    <span>Example {index + 1}</span>
                    {form.samples.length > 1 && (
                      <button type="button" className="pe-remove" onClick={() => removeCase("samples", index)} aria-label={`Remove example ${index + 1}`}>
                        <Icon name="close" className="pb-icon pb-icon--small" />
                      </button>
                    )}
                  </div>
                  <div className="pe-io">
                    <CodeArea label={`Example ${index + 1} input`} placeholder="Input" maxLength={LIMITS.sampleTextMax} value={sample.input} onChange={(value) => updateCase("samples", index, { input: value })} />
                    <CodeArea label={`Example ${index + 1} output`} placeholder="Expected output" maxLength={LIMITS.sampleTextMax} value={sample.output} onChange={(value) => updateCase("samples", index, { output: value })} />
                  </div>
                  <input
                    className="pe-input pe-input--small"
                    maxLength={500}
                    placeholder="Explanation (optional): why is this the answer?"
                    aria-label={`Example ${index + 1} explanation`}
                    value={sample.explanation}
                    onChange={(event) => updateCase("samples", index, { explanation: event.target.value })}
                  />
                </div>
              ))}
              {form.samples.length < LIMITS.samplesMax && (
                <button type="button" className="pe-add" onClick={() => addCase("samples")}>
                  <Icon name="plus" className="pb-icon pb-icon--small" /> Add an example
                </button>
              )}
            </Section>

            <Section
              number="4"
              title="Hidden tests"
              hint="Only you can see these. They grade job seekers' solutions, so cover edge cases."
              done={isDone("hidden")}
              aside={<em className="pe-count">{form.hiddenTests.length}/{LIMITS.hiddenTestsMax}</em>}
            >
              <div className="pe-tests">
                <div className="pe-test pe-test--head" aria-hidden="true">
                  <span>#</span>
                  <span>Input</span>
                  <span>Expected output</span>
                  <span />
                </div>
                {form.hiddenTests.map((test, index) => (
                  <div key={index} className="pe-test">
                    <span className="pe-test-number">{index + 1}</span>
                    <CodeArea label={`Hidden test ${index + 1} input`} maxLength={LIMITS.hiddenTextMax} value={test.input} onChange={(value) => updateCase("hiddenTests", index, { input: value })} />
                    <CodeArea label={`Hidden test ${index + 1} expected output`} maxLength={LIMITS.hiddenTextMax} value={test.output} onChange={(value) => updateCase("hiddenTests", index, { output: value })} />
                    <button
                      type="button"
                      className="pe-remove"
                      disabled={form.hiddenTests.length === 1}
                      onClick={() => removeCase("hiddenTests", index)}
                      aria-label={`Remove hidden test ${index + 1}`}
                    >
                      <Icon name="close" className="pb-icon pb-icon--small" />
                    </button>
                  </div>
                ))}
              </div>
              {form.hiddenTests.length < LIMITS.hiddenTestsMax && (
                <button type="button" className="pe-add" onClick={() => addCase("hiddenTests")}>
                  <Icon name="plus" className="pb-icon pb-icon--small" /> Add a hidden test
                </button>
              )}
            </Section>
          </div>

          <aside className="pe-preview" aria-label="Live preview">
            <div className="pe-preview-head">
              <span>Live preview</span>
              <ul className="pe-checklist">
                {checks.map((check) => (
                  <li key={check.key} className={check.done ? "pe-check--done" : undefined} title={check.done ? undefined : check.hint}>
                    <Icon name={check.done ? "check" : "circle"} className="pb-icon pb-icon--tiny" />
                    {check.label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="pe-preview-body">
              <ProblemView problem={previewProblem} placeholder />
            </div>
          </aside>
        </div>
      </form>
    </PageShell>
  );
}
