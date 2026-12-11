import { useEffect, useState } from "react";
import { ApiError } from "../../api.js";
import PageShell from "../../common/PageShell.jsx";
import { Notice } from "../coding/ui.jsx";
import { runnerApi } from "./api.js";
import { LANGUAGE_LABEL, VerdictBadge, formatKb, formatMs, formatWhen } from "./ui.jsx";

// /problems/submissions: every submission this job seeker made, newest first.
export default function SubmissionsPage({ user }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user.role !== "job_seeker") return;
    setData(null);
    runnerApi
      .submissions({ page })
      .then(setData)
      .catch((requestError) => setError(requestError instanceof ApiError ? requestError.message : "Could not load your submissions."));
  }, [page, user.role]);

  if (user.role !== "job_seeker") {
    window.location.replace("/problems");
    return null;
  }

  return (
    <PageShell user={user}>
      <div className="pb-page cr-page">
        <nav className="pb-crumbs" aria-label="Breadcrumb">
          <a href="/problems">Problem Bank</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">My submissions</span>
        </nav>
        <header className="cr-list-head">
          <h1>My submissions</h1>
          {data && <span className="cr-faint">{data.total} in total · only you can see these</span>}
        </header>
        <Notice>{error}</Notice>
        {!data && !error && <div className="pb-skeleton pb-skeleton--block" />}
        {data && data.submissions.length === 0 && (
          <div className="pb-panel pb-empty">
            <h2>No submissions yet</h2>
            <p>Open a problem, press Solve, and submit your code to see it graded here.</p>
            <a className="pb-btn pb-btn--primary" href="/problems">Browse problems</a>
          </div>
        )}
        {data && data.submissions.length > 0 && (
          <div className="pb-panel cr-table" role="table" aria-label="My submissions">
            <div className="cr-table-row cr-table-row--head" role="row">
              <span role="columnheader">Problem</span>
              <span role="columnheader">Result</span>
              <span role="columnheader">Language</span>
              <span role="columnheader">Tests</span>
              <span role="columnheader">Time</span>
              <span role="columnheader">Memory</span>
              <span role="columnheader">When</span>
            </div>
            {data.submissions.map((submission) => (
              <div key={submission._id} className="cr-table-row" role="row">
                <span role="cell" className="cr-table-title">
                  <a className="cr-row-link" href={`/problems/submissions/${submission._id}`}>
                    {submission.problem?.title || "Deleted problem"}
                  </a>
                  {submission.problem?.deleted && <span className="cr-faint"> (deleted)</span>}
                </span>
                <span role="cell"><VerdictBadge verdict={submission.verdict} /></span>
                <span role="cell">{LANGUAGE_LABEL[submission.language]}</span>
                <span role="cell">{submission.passed}/{submission.total}</span>
                <span role="cell">{formatMs(submission.maxTimeMs)}</span>
                <span role="cell">{formatKb(submission.maxMemoryKb)}</span>
                <span role="cell" className="cr-faint">{formatWhen(submission.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
        {data && data.pages > 1 && (
          <div className="cr-pager">
            <button type="button" className="pb-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
            <span className="cr-faint">Page {data.page} of {data.pages}</span>
            <button type="button" className="pb-btn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older</button>
          </div>
        )}
      </div>
    </PageShell>
  );
}
