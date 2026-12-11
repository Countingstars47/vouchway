import { useEffect, useState } from "react";
import { ApiError } from "../../api.js";
import PageShell from "../../common/PageShell.jsx";
import { Notice } from "../coding/ui.jsx";
import { runnerApi } from "./api.js";
import { CodeEditor, LANGUAGE_LABEL, VerdictBadge, formatKb, formatMs } from "./ui.jsx";

// /problems/submissions/:id: one of your submissions, with its code and every test's result.
export default function SubmissionPage({ user, id }) {
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    runnerApi
      .submission(id)
      .then((data) => setSubmission(data.submission))
      .catch((requestError) => setError(requestError instanceof ApiError ? requestError.message : "Could not load this submission."));
  }, [id]);

  function openInEditor() {
    try {
      window.localStorage.setItem(`vw-solve:${submission.problem._id}:${submission.language}`, submission.code);
      window.localStorage.setItem("vw-solve-language", submission.language);
    } catch {
      // without storage the editor just opens with the last draft
    }
    window.location.assign(`/problems/${submission.problem.slug}/solve`);
  }

  const problem = submission?.problem;
  return (
    <PageShell user={user}>
      <div className="pb-page cr-page">
        <nav className="pb-crumbs" aria-label="Breadcrumb">
          <a href="/problems">Problem Bank</a>
          <span aria-hidden="true">/</span>
          <a href="/problems/submissions">My submissions</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Submission</span>
        </nav>
        <Notice>{error}</Notice>
        {!submission && !error && <div className="pb-skeleton pb-skeleton--block" />}
        {submission && (
          <>
            <div className={`cr-banner cr-banner--${submission.verdict === "accepted" ? "good" : "bad"} cr-banner--page`}>
              <VerdictBadge verdict={submission.verdict} large />
              <div className="cr-banner-text">
                <strong>
                  {problem?.deleted || !problem ? (problem?.title || "Deleted problem") : <a href={`/problems/${problem.slug}`}>{problem.title}</a>}
                </strong>
                <span>
                  {submission.passed} of {submission.total} tests passed · {LANGUAGE_LABEL[submission.language]} ·{" "}
                  {new Date(submission.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </div>
              {problem && !problem.deleted && (
                <button type="button" className="pb-btn" onClick={openInEditor}>
                  Open in the editor
                </button>
              )}
            </div>
            {problem?.deleted && <p className="cr-hint">This problem has been deleted, but your submission is kept.</p>}
            {problem && !problem.deleted && submission.problemVersion !== problem.version && (
              <p className="cr-hint">
                Graded on version {submission.problemVersion} of the problem. It has been edited since (now version {problem.version}),
                so this result shows the tests as they were then.
              </p>
            )}
            {submission.compileError && (
              <div className="cr-compile">
                <strong>Compilation Error</strong>
                <pre>{submission.compileError}</pre>
              </div>
            )}
            <ol className="cr-test-chips">
              {submission.tests.map((test, index) => (
                <li key={index}>
                  <span className="cr-test-chip-name">Test {index + 1}</span>
                  <VerdictBadge verdict={test.verdict} forTest />
                  {test.timeMs !== null && (
                    <span className="cr-facts">
                      {formatMs(test.timeMs)} · {formatKb(test.memoryKb)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            <div className="pb-panel cr-code-view">
              <div className="cr-toolbar">
                <strong>Your code</strong>
                <span className="cr-faint">{LANGUAGE_LABEL[submission.language]}</span>
              </div>
              <div className="cr-code-view-editor" style={{ height: `${Math.min(640, Math.max(200, submission.code.split("\n").length * 20 + 30))}px` }}>
                <CodeEditor language={submission.language} value={submission.code} readOnly />
              </div>
            </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
