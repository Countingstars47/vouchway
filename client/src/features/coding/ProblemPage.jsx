import { useEffect, useMemo, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { problemApi } from "./api.js";
import { renderInline, renderMarkdown } from "./markdown.js";
import { AuthorLine, BookmarkButton, DifficultyBadge, Notice, TopicChips, errorText } from "./ui.jsx";

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function IoBlock({ label, value }) {
  return (
    <div className="pb-io">
      <span className="pb-io-label">{label}</span>
      <pre>{value === "" ? <span className="pb-muted">(empty)</span> : value}</pre>
    </div>
  );
}

function OwnerActions({ problem }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await problemApi.remove(problem._id);
      window.location.assign("/problems?view=mine");
    } catch (requestError) {
      setError(errorText(requestError));
      setBusy(false);
    }
  }

  return (
    <div className="pb-owner-actions">
      <Notice>{error}</Notice>
      {confirming ? (
        <div className="pb-confirm">
          <p>Delete this problem? Job seekers will no longer see it, and their bookmarks are removed.</p>
          <div className="cw-actions">
            <button type="button" className="cw-button cw-button--danger" disabled={busy} onClick={remove}>
              {busy ? "Deleting…" : "Yes, delete"}
            </button>
            <button type="button" className="cw-button" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="cw-actions">
          <a className="cw-button cw-button--primary pb-button-link" href={`/problems/${problem.slug}/edit`}>
            Edit problem
          </a>
          <button type="button" className="cw-button cw-button--danger" onClick={() => setConfirming(true)}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

export default function ProblemPage({ user, slug }) {
  const [problem, setProblem] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    problemApi
      .get(slug)
      .then((data) => setProblem(data.problem))
      .catch((requestError) => setError(errorText(requestError, "Could not load this problem.")));
  }, [slug]);

  // Safe: renderMarkdown escapes all HTML before adding its own tags.
  const statementHtml = useMemo(
    () => (problem ? renderMarkdown(problem.description) : ""),
    [problem],
  );

  if (error) {
    return (
      <PageShell user={user} title="Problem not found" backLink={{ href: "/problems", label: "All problems" }}>
        <Notice>{error}</Notice>
      </PageShell>
    );
  }
  if (!problem) return <PageShell user={user} title="Loading…" />;

  return (
    <PageShell user={user} title={problem.title} backLink={{ href: "/problems", label: "All problems" }}>

      <div className="pb-problem">
        <article className="pb-statement cw-card">
          <div className="pb-statement-meta">
            <DifficultyBadge value={problem.difficulty} />
            <span className="pb-muted">Time limit {problem.timeLimit} s</span>
            <TopicChips topics={problem.topics} />
          </div>

          <div className="pb-markdown" dangerouslySetInnerHTML={{ __html: statementHtml }} />

          <h2 className="pb-section-title">Examples</h2>
          {problem.samples.map((sample, index) => (
            <div key={index} className="pb-example">
              <span className="pb-example-title">Example {index + 1}</span>
              <div className="pb-io-pair">
                <IoBlock label="Input" value={sample.input} />
                <IoBlock label="Output" value={sample.output} />
              </div>
              {sample.explanation && (
                <p className="pb-explanation">
                  <strong>Why: </strong>
                  {/* safe: renderInline escapes HTML first */}
                  <span dangerouslySetInnerHTML={{ __html: renderInline(sample.explanation) }} />
                </p>
              )}
            </div>
          ))}

          {problem.isOwner && problem.hiddenTests && (
            <section className="pb-hidden">
              <h2 className="pb-section-title">
                Hidden tests <span className="pb-lock-note">only you can see these</span>
              </h2>
              <ol className="pb-hidden-list">
                {problem.hiddenTests.map((test, index) => (
                  <li key={index} className="pb-io-pair">
                    <IoBlock label={`Test ${index + 1} input`} value={test.input} />
                    <IoBlock label="Expected output" value={test.output} />
                  </li>
                ))}
              </ol>
            </section>
          )}
        </article>

        <aside className="pb-side">
          <div className="cw-card pb-side-card">
            {user.role === "job_seeker" && <BookmarkButton problem={problem} />}
            {problem.isOwner && <OwnerActions problem={problem} />}

            <dl className="pb-facts">
              <div>
                <dt>Posted by</dt>
                <dd>
                  <AuthorLine author={problem.author} company={problem.company} />
                  {problem.author?.jobTitle && <span className="pb-muted">{problem.author.jobTitle}</span>}
                </dd>
              </div>
              <div>
                <dt>Hidden tests</dt>
                <dd>
                  <svg className="pb-lock" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="5" y="10.5" width="14" height="9.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
                    <path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  </svg>
                  {problem.hiddenTestCount} test
                  {problem.hiddenTestCount === 1 ? "" : "s"}
                  <span className="pb-muted">Used to grade solutions. Never shown to job seekers.</span>
                </dd>
              </div>
              <div>
                <dt>Saved by</dt>
                <dd>
                  {problem.bookmarkCount} job seeker{problem.bookmarkCount === 1 ? "" : "s"}
                </dd>
              </div>
              <div>
                <dt>Added</dt>
                <dd>
                  {formatDate(problem.createdAt)}
                  {problem.version > 1 && <span className="pb-muted">Edited · version {problem.version}</span>}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
