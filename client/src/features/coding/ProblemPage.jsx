import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { problemApi } from "./api.js";
import ProblemView from "./ProblemView.jsx";
import { BookmarkButton, Icon, Notice, VerifiedMark, errorText } from "./ui.jsx";

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Crumbs({ title }) {
  return (
    <nav className="pb-crumbs" aria-label="Breadcrumb">
      <a href="/problems">Problem Bank</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{title}</span>
    </nav>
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

  if (confirming) {
    return (
      <div className="pd-confirm" role="alertdialog" aria-label="Delete this problem?">
        <p>
          <strong>Delete this problem?</strong> Job seekers will no longer see it, and it is
          removed from their saved lists.
        </p>
        <Notice>{error}</Notice>
        <div className="pd-confirm-actions">
          <button type="button" className="pb-btn pb-btn--danger" disabled={busy} onClick={remove}>
            {busy ? "Deleting…" : "Delete problem"}
          </button>
          <button type="button" className="pb-btn" disabled={busy} onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="pd-owner-actions">
      <a className="pb-btn pb-btn--primary" href={`/problems/${problem.slug}/edit`}>
        Edit problem
      </a>
      <button type="button" className="pb-btn pb-btn--ghost-danger" onClick={() => setConfirming(true)}>
        Delete
      </button>
    </div>
  );
}

function HiddenTests({ tests }) {
  return (
    <section className="pb-panel pd-hidden" aria-labelledby="hidden-tests-title">
      <div className="pd-hidden-head">
        <h2 id="hidden-tests-title">
          <Icon name="lock" className="pb-icon pb-icon--small" /> Hidden tests
        </h2>
        <span className="pd-only-you">Only you can see these</span>
      </div>
      <div className="pd-test-table">
        <div className="pd-test-row pd-test-row--head">
          <span>#</span>
          <span>Input</span>
          <span>Expected output</span>
        </div>
        {tests.map((test, index) => (
          <div key={index} className="pd-test-row">
            <span className="pd-test-number">{index + 1}</span>
            <pre>{test.input || " "}</pre>
            <pre>{test.output}</pre>
          </div>
        ))}
      </div>
    </section>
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

  if (error) {
    return (
      <PageShell user={user}>
        <div className="pb-page">
          <Crumbs title="Not found" />
          <div className="pb-panel pb-empty">
            <h2>This problem isn't available</h2>
            <p>{error} It may have been deleted by its author.</p>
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
          <div className="pb-skeleton pb-skeleton--title" />
          <div className="pb-skeleton pb-skeleton--block" />
        </div>
      </PageShell>
    );
  }

  const seeker = user.role === "job_seeker";

  return (
    <PageShell user={user}>
      <div className="pb-page">
        <Crumbs title={problem.title} />
        <div className="pd-layout">
          <div className="pd-main">
            <div className="pb-panel">
              <ProblemView problem={problem} />
            </div>
            {problem.isOwner && problem.hiddenTests && <HiddenTests tests={problem.hiddenTests} />}
          </div>

          <aside className="pd-aside" aria-label="About this problem">
            <div className="pb-panel pd-aside-panel">
              {seeker && (
                <>
                  <BookmarkButton problem={problem} />
                  <p className="pd-aside-note">
                    Saved problems appear under <a href="/problems?view=saved">Saved</a> on the Problem Bank.
                  </p>
                </>
              )}
              {problem.isOwner && <OwnerActions problem={problem} />}

              <div className="pd-author">
                <span className="pd-avatar" aria-hidden="true">
                  {(problem.author?.fullName || "?").slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <div className="pd-author-name">
                    {problem.author?.fullName}
                    {problem.author?.verified && <VerifiedMark company={problem.company?.name} />}
                  </div>
                  <div className="pd-author-role">
                    {problem.author?.jobTitle ? `${problem.author.jobTitle} · ` : ""}
                    {problem.company?.name}
                  </div>
                </div>
              </div>

              <dl className="pd-stats">
                <div>
                  <dt>Hidden tests</dt>
                  <dd>
                    <Icon name="lock" className="pb-icon pb-icon--small" /> {problem.hiddenTestCount}
                  </dd>
                </div>
                <div>
                  <dt>Saved by</dt>
                  <dd>{problem.bookmarkCount}</dd>
                </div>
                <div>
                  <dt>Added</dt>
                  <dd>{formatDate(problem.createdAt)}</dd>
                </div>
                {problem.version > 1 && (
                  <div>
                    <dt>Version</dt>
                    <dd>{problem.version}</dd>
                  </div>
                )}
              </dl>
              <p className="pd-aside-note">
                Solutions are graded against the hidden tests. Job seekers never see them.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
