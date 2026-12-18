import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../api.js";
import PageShell from "../../common/PageShell.jsx";
import { problemApi } from "../coding/api.js";
import ProblemView from "../coding/ProblemView.jsx";
import { Notice } from "../coding/ui.jsx";
import { runnerApi } from "./api.js";
import { parseErrors, toMonacoMarkers } from "./errorMarkers.js";
import monaco from "./monaco.js";
import { TEMPLATES } from "./templates.js";
import { CodeEditor, LANGUAGE_LABEL, OutputBox, VerdictBadge, formatKb, formatMs, formatWhen } from "./ui.jsx";

const LANGUAGE_KEY = "vw-solve-language";
const draftKey = (problemId, language) => `vw-solve:${problemId}:${language}`;

// Browser storage can be unavailable (private mode): the page still works without it.
function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function startingLanguage() {
  const saved = readStorage(LANGUAGE_KEY);
  return saved && TEMPLATES[saved] ? saved : "python";
}

const message = (error, fallback) => (error instanceof ApiError ? error.message : fallback);

// ---------- results ----------

// "Line 5: expected ';' before 'cout'" buttons; each one moves the cursor to the error.
function ErrorSpots({ spots, onJump }) {
  if (!spots.length) return null;
  return (
    <div className="cr-spots" role="group" aria-label="Errors in your code">
      <span className="cr-spots-label">Underlined in your code:</span>
      {spots.map((spot, index) => (
        <button key={index} type="button" className={`cr-spot cr-spot--${spot.severity}`} onClick={() => onJump(spot)}>
          <strong>Line {spot.line}</strong>
          <span>{spot.message}</span>
        </button>
      ))}
    </div>
  );
}

export function TestFacts({ timeMs, memoryKb }) {
  if (timeMs === null && memoryKb === null) return null;
  return (
    <span className="cr-facts">
      {formatMs(timeMs)} · {formatKb(memoryKb)}
    </span>
  );
}

export function CompileError({ text }) {
  if (!text) return null;
  return (
    <div className="cr-compile">
      <strong>Compilation Error</strong>
      <pre>{text}</pre>
    </div>
  );
}

export function ExampleResults({ result }) {
  if (!result) {
    return (
      <p className="cr-hint">
        <strong>Run</strong> tries your code on the examples and shows your output next to the expected one.{" "}
        <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also runs it.
      </p>
    );
  }
  return (
    <div className="cr-results">
      <CompileError text={result.compileError} />
      {result.tests.map((test, index) => (
        <section key={index} className="cr-case">
          <header className="cr-case-head">
            <span>Example {index + 1}</span>
            <VerdictBadge verdict={test.verdict} forTest />
            <TestFacts timeMs={test.timeMs} memoryKb={test.memoryKb} />
          </header>
          {test.verdict !== "not_run" && (
            <div className="cr-case-grid">
              <OutputBox label="Input" text={test.input} />
              <OutputBox label="Expected output" text={test.expected} />
              <OutputBox label="Your output" text={test.output} tone={test.verdict === "accepted" ? "good" : "bad"} />
            </div>
          )}
          {test.error && <OutputBox label="Error output (stderr)" text={test.error} tone="bad" />}
        </section>
      ))}
    </div>
  );
}

export const CUSTOM_STATUS = {
  finished: "Finished",
  time_limit_exceeded: "Time Limit Exceeded",
  memory_limit_exceeded: "Memory Limit Exceeded",
};

function CustomRun({ value, onChange, result }) {
  return (
    <div className="cr-custom">
      <label className="cr-custom-input">
        <span>Your input</span>
        <textarea
          value={value}
          spellCheck={false}
          placeholder="Type any input to try your code on. Run uses it while this tab is open."
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      {result && (
        <div className="cr-custom-result">
          <header className="cr-case-head">
            <span className={`cr-status cr-status--${result.status === "finished" ? "good" : "bad"}`}>
              {CUSTOM_STATUS[result.status] || `Exited with code ${result.exitCode}`}
            </span>
            <TestFacts timeMs={result.timeMs} memoryKb={result.memoryKb} />
          </header>
          <OutputBox label="Output" text={result.output} />
          {result.error && <OutputBox label="Error output (stderr)" text={result.error} tone="bad" />}
          {result.truncated && <p className="cr-hint">The output was long, so only the start is shown.</p>}
        </div>
      )}
    </div>
  );
}

function SubmissionResult({ submission }) {
  const accepted = submission.verdict === "accepted";
  return (
    <div className="cr-results">
      <div className={`cr-banner cr-banner--${accepted ? "good" : "bad"}`}>
        <VerdictBadge verdict={submission.verdict} large />
        <span>
          {submission.verdict === "compilation_error"
            ? "Your code didn't compile, so no tests ran."
            : `${submission.passed} of ${submission.total} hidden tests passed.`}
          {accepted && " Nicely done: this problem is now marked solved."}
        </span>
        <a href={`/problems/submissions/${submission._id}`}>View submission</a>
      </div>
      <CompileError text={submission.compileError} />
      {submission.verdict === "runtime_error" && (
        <p className="cr-hint">Error messages from hidden tests aren't shown. Press Run to see the error on the examples.</p>
      )}
      <ol className="cr-test-chips">
        {submission.tests.map((test, index) => (
          <li key={index}>
            <span className="cr-test-chip-name">Test {index + 1}</span>
            <VerdictBadge verdict={test.verdict} forTest />
            <TestFacts timeMs={test.timeMs} memoryKb={test.memoryKb} />
          </li>
        ))}
      </ol>
      <p className="cr-hint">Hidden tests are graded on the server. Their inputs and expected outputs are never shown.</p>
    </div>
  );
}

function AuthorResult({ test }) {
  const passed = test.verdict === "accepted";
  return (
    <div className="cr-results">
      <div className={`cr-banner cr-banner--${passed ? "good" : "bad"}`}>
        <VerdictBadge verdict={test.verdict} large />
        <span>
          {passed
            ? test.tested
              ? `Your solution passed all ${test.tests.length} tests. Job seekers now see "Tested by author".`
              : "Your solution passed, but the problem was edited meanwhile. Test it again."
            : "Fix the failing tests (or your solution), then test again."}
        </span>
      </div>
      <CompileError text={test.compileError} />
      {test.tests.map((item, index) => (
        <details key={index} className="cr-case" open={item.verdict !== "accepted" && item.verdict !== "not_run"}>
          <summary className="cr-case-head">
            <span>{item.label}</span>
            <VerdictBadge verdict={item.verdict} forTest />
            <TestFacts timeMs={item.timeMs} memoryKb={item.memoryKb} />
          </summary>
          <div className="cr-case-grid">
            <OutputBox label="Input" text={item.input} />
            <OutputBox label="Expected output" text={item.expected} />
            <OutputBox label="Your output" text={item.output} tone={item.verdict === "accepted" ? "good" : "bad"} />
          </div>
          {item.error && <OutputBox label="Error output (stderr)" text={item.error} tone="bad" />}
        </details>
      ))}
    </div>
  );
}

// ---------- this problem's submissions ----------

function MySubmissions({ problem, refreshKey, onLoadCode }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);

  useEffect(() => {
    runnerApi
      .submissions({ problem: problem._id })
      .then(setData)
      .catch((requestError) => setError(message(requestError, "Could not load your submissions.")));
  }, [problem._id, refreshKey]);

  async function toggle(id) {
    if (open?._id === id) {
      setOpen(null);
      return;
    }
    try {
      setOpen((await runnerApi.submission(id)).submission);
    } catch (requestError) {
      setError(message(requestError, "Could not open that submission."));
    }
  }

  if (error) return <Notice>{error}</Notice>;
  if (!data) return <div className="pb-skeleton pb-skeleton--block" />;
  if (!data.submissions.length) {
    return <p className="cr-hint">No submissions yet. When your examples pass, press Submit to grade your code on the hidden tests.</p>;
  }
  return (
    <ul className="cr-history">
      {data.submissions.map((submission) => (
        <li key={submission._id} className={open?._id === submission._id ? "cr-history-open" : undefined}>
          <button type="button" className="cr-history-row" aria-expanded={open?._id === submission._id} onClick={() => toggle(submission._id)}>
            <VerdictBadge verdict={submission.verdict} />
            <span>{LANGUAGE_LABEL[submission.language]}</span>
            <span>
              {submission.passed}/{submission.total}
            </span>
            <span className="cr-faint">{formatWhen(submission.createdAt)}</span>
          </button>
          {open?._id === submission._id && (
            <div className="cr-history-detail">
              <ol className="cr-test-chips cr-test-chips--compact">
                {open.tests.map((test, index) => (
                  <li key={index}>
                    <span className="cr-test-chip-name">Test {index + 1}</span>
                    <VerdictBadge verdict={test.verdict} forTest />
                    <TestFacts timeMs={test.timeMs} memoryKb={test.memoryKb} />
                  </li>
                ))}
              </ol>
              {open.problemVersion !== problem.version && (
                <p className="cr-hint">Graded on version {open.problemVersion}; the problem has been edited since.</p>
              )}
              <div className="cr-history-actions">
                <button type="button" className="pb-btn" onClick={() => onLoadCode(open)}>
                  Load this code into the editor
                </button>
                <a className="pb-btn" href={`/problems/submissions/${open._id}`}>
                  Open
                </a>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

// ---------- the page ----------

export default function SolvePage({ user, slug }) {
  const [problem, setProblem] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [language, setLanguage] = useState(startingLanguage);
  const [code, setCode] = useState("");
  const [leftTab, setLeftTab] = useState(() =>
    new URLSearchParams(window.location.search).get("tab") === "submissions" ? "submissions" : "problem",
  );
  const [consoleTab, setConsoleTab] = useState("examples");
  const [customInput, setCustomInput] = useState("");
  const [runResult, setRunResult] = useState(null);
  const [customResult, setCustomResult] = useState(null);
  const [finalResult, setFinalResult] = useState(null); // { kind: "submission" | "author", data }
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const [historyKey, setHistoryKey] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const actions = useRef({});
  const consoleRef = useRef(null);
  const editorRef = useRef(null);
  const [errorSpots, setErrorSpots] = useState([]);

  useEffect(() => {
    problemApi
      .get(slug)
      .then((data) => setProblem(data.problem))
      .catch((requestError) => setLoadError(message(requestError, "Could not load this problem.")));
    runnerApi.meta().then(setMeta).catch(() => {});
  }, [slug]);

  // Underlines the lines an error message points to (until the next run).
  const showErrors = useCallback(
    (text, ranCode) => {
      const spots = parseErrors(language, text, ranCode);
      setErrorSpots(spots);
      const model = editorRef.current?.getModel();
      if (model) monaco.editor.setModelMarkers(model, "vouchway-run", toMonacoMarkers(monaco, model, spots));
    },
    [language],
  );
  const clearErrors = useCallback(() => {
    setErrorSpots([]);
    const model = editorRef.current?.getModel();
    if (model) monaco.editor.setModelMarkers(model, "vouchway-run", []);
  }, []);

  function jumpTo(spot) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.revealLineInCenter(spot.line);
    editor.setPosition({ lineNumber: spot.line, column: spot.column || editor.getModel().getLineFirstNonWhitespaceColumn(spot.line) || 1 });
    editor.focus();
  }

  // The draft for this problem and language (kept in this browser), or the starter template.
  useEffect(() => {
    if (!problem) return;
    clearErrors();
    setCode(readStorage(draftKey(problem._id, language)) ?? TEMPLATES[language]);
    writeStorage(LANGUAGE_KEY, language);
  }, [problem, language]);

  const changeCode = (next) => {
    setCode(next);
    if (problem) writeStorage(draftKey(problem._id, language), next === TEMPLATES[language] ? null : next);
  };

  const refreshUsage = useCallback((usage) => {
    if (usage) setMeta((current) => (current ? { ...current, usage } : current));
    else runnerApi.meta().then(setMeta).catch(() => {});
  }, []);

  async function act(kind, work) {
    if (busy) return;
    setBusy(kind);
    setActionError("");
    clearErrors();
    requestAnimationFrame(() => consoleRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    try {
      await work();
    } catch (requestError) {
      setActionError(message(requestError, "Something went wrong. Check your connection."));
      refreshUsage();
    } finally {
      setBusy("");
    }
  }

  const run = () =>
    act("run", async () => {
      if (consoleTab === "custom") {
        const ran = code;
        const result = await runnerApi.run(problem._id, { language, code: ran, customInput });
        setCustomResult(result.run);
        refreshUsage(result.usage);
        if (result.run.status !== "finished") showErrors(result.run.error, ran);
        return;
      }
      setConsoleTab("examples");
      const ran = code;
      const result = await runnerApi.run(problem._id, { language, code: ran });
      setRunResult(result.run);
      refreshUsage(result.usage);
      showErrors(result.run.compileError || result.run.tests.find((test) => test.verdict === "runtime_error" && test.error)?.error || "", ran);
    });

  const submit = () =>
    act("submit", async () => {
      setConsoleTab("result");
      const ran = code;
      const result = await runnerApi.submit(problem._id, { language, code: ran });
      setFinalResult({ kind: "submission", data: result.submission });
      showErrors(result.submission.compileError, ran);
      refreshUsage(result.usage);
      setHistoryKey((key) => key + 1);
      if (result.submission.verdict === "accepted") setProblem((current) => ({ ...current, solved: true }));
    });

  const authorTest = () =>
    act("test", async () => {
      setConsoleTab("result");
      const ran = code;
      const result = await runnerApi.authorTest(problem._id, { language, code: ran });
      setFinalResult({ kind: "author", data: result.test });
      showErrors(result.test.compileError || result.test.tests.find((test) => test.verdict === "runtime_error" && test.error)?.error || "", ran);
      refreshUsage(result.usage);
      if (result.test.tested) setProblem((current) => ({ ...current, testedByAuthor: true }));
    });

  actions.current = { run, submit: problem?.isOwner ? authorTest : submit };

  function addShortcuts(editor) {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => actions.current.run());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => actions.current.submit());
  }

  function loadSubmission(submission) {
    if (submission.language !== language) {
      writeStorage(draftKey(problem._id, submission.language), submission.code);
      setLanguage(submission.language);
    } else {
      changeCode(submission.code);
    }
  }

  if (loadError) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <div className="pb-panel pb-empty">
            <h2>This problem isn't available</h2>
            <p>{loadError}</p>
            <a className="pb-btn pb-btn--primary" href="/problems">Browse problems</a>
          </div>
        </div>
      </PageShell>
    );
  }
  if (!problem) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <div className="pb-skeleton pb-skeleton--block" />
        </div>
      </PageShell>
    );
  }

  const seeker = user.role === "job_seeker";
  const author = problem.isOwner;
  if (!seeker && !author) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <div className="pb-panel pb-empty">
            <h2>Solving is for job seekers</h2>
            <p>Job seekers solve problems here. Referrers can test their own problems from the same page.</p>
            <a className="pb-btn pb-btn--primary" href={`/problems/${problem.slug}`}>Back to the problem</a>
          </div>
        </div>
      </PageShell>
    );
  }

  const usage = meta?.usage;
  const runsLeft = usage ? usage.runs.max - usage.runs.used : null;
  const finalKind = author ? "authorTests" : "submits";
  const finalLeft = usage ? usage[finalKind].max - usage[finalKind].used : null;
  const notSetUp = meta && !meta.configured;

  return (
    <PageShell user={user}>
      <div className="pb-page cr-page">
        <div className="cr-top">
          <nav className="pb-crumbs" aria-label="Breadcrumb">
            <a href="/problems">Problem Bank</a>
            <span aria-hidden="true">/</span>
            <a href={`/problems/${problem.slug}`}>{problem.title}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{author ? "Test your solution" : "Solve"}</span>
          </nav>
          {usage && (
            <span className="cr-usage" title="Daily limits reset at midnight (Bangladesh time)">
              Runs {usage.runs.used}/{usage.runs.max}
              {" · "}
              {author ? "Tests" : "Submits"} {usage[finalKind].used}/{usage[finalKind].max} today
            </span>
          )}
        </div>

        {author && (
          <Notice kind="success">
            You're testing your own problem. "Test against all tests" runs your solution on the examples and every hidden test
            {problem.testedByAuthor ? " (this version is already marked Tested by author)." : ". If it all passes, job seekers see “Tested by author”."}
          </Notice>
        )}
        {notSetUp && (
          <Notice>The code runner isn't set up on this server yet: add ONLINECOMPILER_API_KEY to server/.env and restart.</Notice>
        )}

        <div className="cr-layout">
          <section className="pb-panel cr-left" aria-label="Problem">
            {seeker && (
              <div className="cr-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={leftTab === "problem"} className={leftTab === "problem" ? "cr-tab cr-tab--on" : "cr-tab"} onClick={() => setLeftTab("problem")}>
                  Problem
                </button>
                <button type="button" role="tab" aria-selected={leftTab === "submissions"} className={leftTab === "submissions" ? "cr-tab cr-tab--on" : "cr-tab"} onClick={() => setLeftTab("submissions")}>
                  My submissions
                </button>
              </div>
            )}
            <div className="cr-left-body">
              {leftTab === "submissions" && seeker ? (
                <MySubmissions problem={problem} refreshKey={historyKey} onLoadCode={loadSubmission} />
              ) : (
                <ProblemView problem={problem} />
              )}
            </div>
          </section>

          <section className="cr-right" aria-label="Code">
            <div className="pb-panel cr-editor-panel">
              <div className="cr-toolbar">
                <label className="cr-language">
                  <span className="pb-sr-only">Language</span>
                  <select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={Boolean(busy)}>
                    {(meta?.languages || Object.keys(TEMPLATES).map((id) => ({ id, label: LANGUAGE_LABEL[id] }))).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.version || item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="cr-toolbar-note">
                  {language === "java" ? "Use public class Main. " : ""}Read standard input, print to standard output.
                </span>
                {confirmReset ? (
                  <span className="cr-reset-confirm">
                    Replace your code with the template?
                    <button type="button" className="cr-link-button" onClick={() => { changeCode(TEMPLATES[language]); setConfirmReset(false); }}>
                      Yes
                    </button>
                    <button type="button" className="cr-link-button" onClick={() => setConfirmReset(false)}>
                      No
                    </button>
                  </span>
                ) : (
                  <button type="button" className="cr-link-button" onClick={() => setConfirmReset(true)}>
                    Reset to template
                  </button>
                )}
              </div>
              <div className="cr-editor">
                <CodeEditor language={language} value={code} onChange={changeCode} onMount={addShortcuts} />
              </div>
              <div className="cr-actions">
                <span className="cr-faint">
                  {runsLeft !== null && `${runsLeft} run${runsLeft === 1 ? "" : "s"} and ${finalLeft} ${author ? "test" : "submission"}${finalLeft === 1 ? "" : "s"} left today`}
                </span>
                <button type="button" className="pb-btn" disabled={Boolean(busy) || notSetUp || runsLeft === 0} onClick={run}>
                  {busy === "run" ? "Running…" : consoleTab === "custom" ? "Run with my input" : "Run"}
                </button>
                <button type="button" className="pb-btn pb-btn--primary" disabled={Boolean(busy) || notSetUp || finalLeft === 0} onClick={author ? authorTest : submit}>
                  {author ? (busy === "test" ? "Testing…" : "Test against all tests") : busy === "submit" ? "Submitting…" : "Submit"}
                </button>
              </div>
            </div>

            <div className="pb-panel cr-console" ref={consoleRef}>
              <div className="cr-tabs" role="tablist">
                {[
                  ["examples", "Examples"],
                  ["custom", "Custom input"],
                  ["result", author ? "Full test" : "Submission"],
                ].map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={consoleTab === key} className={consoleTab === key ? "cr-tab cr-tab--on" : "cr-tab"} onClick={() => setConsoleTab(key)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="cr-console-body" aria-live="polite">
                <Notice>{actionError}</Notice>
                {!busy && <ErrorSpots spots={errorSpots} onJump={jumpTo} />}
                {busy && <p className="cr-running">{busy === "run" ? "Running…" : busy === "submit" ? "Grading on the hidden tests…" : "Running every test…"}</p>}
                {!busy && consoleTab === "examples" && <ExampleResults result={runResult} />}
                {consoleTab === "custom" && !busy && <CustomRun value={customInput} onChange={setCustomInput} result={customResult} />}
                {!busy && consoleTab === "result" && (
                  finalResult ? (
                    finalResult.kind === "submission" ? <SubmissionResult submission={finalResult.data} /> : <AuthorResult test={finalResult.data} />
                  ) : (
                    <p className="cr-hint">
                      {author
                        ? "Test against all tests runs your solution on the examples and every hidden test, with full details."
                        : "Submit grades your code on every hidden test. Each test shows its result, time and memory."}{" "}
                      <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> also does it.
                    </p>
                  )
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  );
}
