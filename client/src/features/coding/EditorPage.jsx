import { useEffect, useMemo, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { problemApi } from "./api.js";
import { renderMarkdown } from "./markdown.js";
import { DifficultyBadge, Notice, errorText } from "./ui.jsx";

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

function validate(form) {
  const title = form.title.trim();
  if (title.length < LIMITS.titleMin) return "Give the problem a title (at least 3 characters).";
  if (form.description.trim().length < LIMITS.descriptionMin) return "Write a problem statement (at least 20 characters).";
  if (form.topics.length === 0) return "Choose at least one topic.";
  for (const [index, sample] of form.samples.entries()) {
    if (!sample.output.trim()) return `Sample ${index + 1} needs an expected output.`;
  }
  for (const [index, test] of form.hiddenTests.entries()) {
    if (!test.output.trim()) return `Hidden test ${index + 1} needs an expected output.`;
  }
  return "";
}

function CaseEditor({ label, value, onChange, onRemove, textMax, withExplanation }) {
  const set = (field) => (event) => onChange({ ...value, [field]: event.target.value });
  return (
    <div className="pb-case">
      <div className="pb-case-head">
        <span>{label}</span>
        {onRemove && (
          <button type="button" className="pb-link-button" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
      <div className="pb-io-pair">
        <label className="pb-field">
          <span>Input</span>
          <textarea className="pb-code-input" rows={3} maxLength={textMax} value={value.input} onChange={set("input")} spellCheck={false} />
        </label>
        <label className="pb-field">
          <span>Expected output</span>
          <textarea className="pb-code-input" rows={3} maxLength={textMax} value={value.output} onChange={set("output")} spellCheck={false} />
        </label>
      </div>
      {withExplanation && (
        <label className="pb-field">
          <span>Explanation (optional)</span>
          <input className="text-input" maxLength={500} value={value.explanation} onChange={set("explanation")} placeholder="Why is this the answer?" />
        </label>
      )}
    </div>
  );
}

export default function EditorPage({ user, slug }) {
  const editing = Boolean(slug);
  const [form, setForm] = useState(editing ? null : blankForm());
  const [problemId, setProblemId] = useState("");
  const [topics, setTopics] = useState([]);
  const [tab, setTab] = useState("write");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState("");
  const [saving, setSaving] = useState(false);

  const approved = user.role === "referrer" && user.verificationStatus === "approved";

  useEffect(() => {
    problemApi.meta().then((data) => setTopics(data.topics)).catch(() => {});
    if (!editing) return;
    problemApi
      .get(slug)
      .then(({ problem }) => {
        if (!problem.isOwner) {
          setBlocked("You can only edit problems you added.");
          return;
        }
        setProblemId(problem._id);
        setForm(formFromProblem(problem));
      })
      .catch((requestError) => setBlocked(errorText(requestError, "Could not load this problem.")));
  }, [editing, slug]);

  const previewHtml = useMemo(() => (form ? renderMarkdown(form.description) : ""), [form]);

  if (!approved) {
    return (
      <PageShell user={user} title={editing ? "Edit problem" : "Add a problem"}>
        <div className="cw-notice cw-notice--pending">
          Only verified referrers can add and edit problems.{" "}
          <a href="/problems">Back to the problem bank</a>
        </div>
      </PageShell>
    );
  }
  if (blocked) {
    return (
      <PageShell user={user} title="Edit problem" backLink={{ href: "/problems", label: "All problems" }}>
        <Notice>{blocked}</Notice>
      </PageShell>
    );
  }
  if (!form) return <PageShell user={user} title="Loading…" />;

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));
  const updateList = (key, index, value) =>
    setForm((current) => ({ ...current, [key]: current[key].map((item, i) => (i === index ? value : item)) }));
  const removeFrom = (key, index) =>
    setForm((current) => ({ ...current, [key]: current[key].filter((_item, i) => i !== index) }));
  const addTo = (key) => setForm((current) => ({ ...current, [key]: [...current[key], emptyCase()] }));

  const toggleTopic = (topic) => {
    if (form.topics.includes(topic)) update({ topics: form.topics.filter((item) => item !== topic) });
    else if (form.topics.length < LIMITS.topicsMax) update({ topics: [...form.topics, topic] });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = validate(form);
    setError(problem);
    if (problem) return;

    const body = {
      title: form.title,
      difficulty: form.difficulty,
      timeLimit: Number(form.timeLimit),
      topics: form.topics,
      description: form.description,
      samples: form.samples.map(({ input, output, explanation }) => ({ input, output, explanation })),
      hiddenTests: form.hiddenTests.map(({ input, output }) => ({ input, output })),
    };
    setSaving(true);
    try {
      const result = editing ? await problemApi.update(problemId, body) : await problemApi.create(body);
      window.location.assign(`/problems/${result.problem.slug}`);
    } catch (requestError) {
      setError(errorText(requestError, "Could not save the problem."));
      setSaving(false);
    }
  }

  return (
    <PageShell
      user={user}
      title={editing ? "Edit problem" : "Add a problem"}
      description="Share the kind of problem your team asks in interviews. It is tagged with your company and your verified name."
      backLink={editing ? { href: `/problems/${slug}`, label: "Back to the problem" } : { href: "/problems", label: "All problems" }}
    >

      <form className="pb-editor" onSubmit={handleSubmit} noValidate>
        <section className="cw-card">
          <h2>Basics</h2>
          <div className="pb-field">
            <label htmlFor="pb-title">Title</label>
            <input
              id="pb-title"
              className="text-input"
              maxLength={LIMITS.titleMax}
              placeholder="For example: Longest Unique Substring"
              value={form.title}
              onChange={(event) => update({ title: event.target.value })}
            />
          </div>

          <div className="pb-basics-row">
            <div className="pb-field">
              <span>Difficulty</span>
              <div className="pb-segmented" role="radiogroup" aria-label="Difficulty">
                {DIFFICULTIES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={form.difficulty === value}
                    className={`pb-segment${form.difficulty === value ? ` pb-segment--on pb-segment--${value.toLowerCase()}` : ""}`}
                    onClick={() => update({ difficulty: value })}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
            <div className="pb-field">
              <label htmlFor="pb-time">Time limit</label>
              <select
                id="pb-time"
                className="text-input"
                value={form.timeLimit}
                onChange={(event) => update({ timeLimit: Number(event.target.value) })}
              >
                {[1, 2, 3, 4, 5].map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} second{seconds === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pb-field">
            <span>
              Topics <span className="pb-counter">{form.topics.length} / {LIMITS.topicsMax}</span>
            </span>
            <div className="pb-topic-picker">
              {topics.map((topic) => {
                const on = form.topics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && form.topics.length >= LIMITS.topicsMax}
                    className={`pb-chip${on ? " pb-chip--on" : ""}`}
                    onClick={() => toggleTopic(topic)}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="cw-card">
          <div className="pb-card-head">
            <h2>Problem statement</h2>
            <div className="pb-segmented pb-segmented--small" role="tablist">
              {[["write", "Write"], ["preview", "Preview"]].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`pb-segment${tab === key ? " pb-segment--on" : ""}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {tab === "write" ? (
            <textarea
              className="pb-code-input pb-statement-input"
              rows={14}
              maxLength={LIMITS.descriptionMax}
              value={form.description}
              onChange={(event) => update({ description: event.target.value })}
              aria-label="Problem statement"
            />
          ) : (
            <div className="pb-markdown pb-preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          )}
          <p className="pb-hint">
            Supports <code>### headings</code>, <code>**bold**</code>, <code>`code`</code>, lists and{" "}
            <code>```code blocks```</code>. {form.description.length} / {LIMITS.descriptionMax}
          </p>
        </section>

        <section className="cw-card">
          <div className="pb-card-head">
            <h2>
              Sample tests <span className="pb-counter">{form.samples.length} / {LIMITS.samplesMax}</span>
            </h2>
            <span className="pb-hint">Shown to everyone as examples.</span>
          </div>
          {form.samples.map((sample, index) => (
            <CaseEditor
              key={index}
              label={`Sample ${index + 1}`}
              value={sample}
              textMax={LIMITS.sampleTextMax}
              withExplanation
              onChange={(value) => updateList("samples", index, value)}
              onRemove={form.samples.length > 1 ? () => removeFrom("samples", index) : null}
            />
          ))}
          {form.samples.length < LIMITS.samplesMax && (
            <button type="button" className="cw-button" onClick={() => addTo("samples")}>
              + Add sample
            </button>
          )}
        </section>

        <section className="cw-card pb-hidden-card">
          <div className="pb-card-head">
            <h2>
              Hidden tests <span className="pb-counter">{form.hiddenTests.length} / {LIMITS.hiddenTestsMax}</span>
            </h2>
            <span className="pb-hint">Only you can see these. They grade job seekers' solutions.</span>
          </div>
          {form.hiddenTests.map((test, index) => (
            <CaseEditor
              key={index}
              label={`Hidden test ${index + 1}`}
              value={test}
              textMax={LIMITS.hiddenTextMax}
              onChange={(value) => updateList("hiddenTests", index, value)}
              onRemove={form.hiddenTests.length > 1 ? () => removeFrom("hiddenTests", index) : null}
            />
          ))}
          {form.hiddenTests.length < LIMITS.hiddenTestsMax && (
            <button type="button" className="cw-button" onClick={() => addTo("hiddenTests")}>
              + Add hidden test
            </button>
          )}
        </section>

        <div className="pb-savebar">
          <div className="pb-savebar-info">
            <DifficultyBadge value={form.difficulty} />
            <span>{form.title.trim() || "Untitled problem"}</span>
          </div>
          {error && (
            <span className="pb-savebar-error" role="alert">
              {error}
            </span>
          )}
          <a className="cw-button pb-button-link" href={editing ? `/problems/${slug}` : "/problems"}>
            Cancel
          </a>
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save changes" : "Publish problem"}
          </button>
        </div>
      </form>
    </PageShell>
  );
}
