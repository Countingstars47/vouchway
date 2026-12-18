import { useCallback, useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { Avatar, expiresIn, formatDate, Icon, Notice, StatusChip, WaitingMeter } from "./ui.jsx";

const TABS = [
  { id: "", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "sent", label: "Waiting" },
  { id: "answered", label: "Answered" },
];

function readTab() {
  const tab = new URLSearchParams(window.location.search).get("tab") || "";
  return TABS.some((item) => item.id === tab) ? tab : "";
}

// /referrals: the seeker's requests, the waiting limit, and a way to start a new one.
export default function RequestsPage({ user }) {
  const [tab, setTab] = useState(readTab);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    referralApi
      .list(tab)
      .then(setData)
      .catch((reason) => setError(reason.message));
  }, [tab]);

  useEffect(load, [load]);

  const chooseTab = (id) => {
    setTab(id);
    setData(null);
    const url = id ? `/referrals?tab=${id}` : "/referrals";
    window.history.replaceState(null, "", url);
  };

  const copy = async (request) => {
    setBusy(request._id);
    try {
      const result = await referralApi.copy(request._id);
      window.location.assign(`/referrals/${result.request._id}/edit?copied=1`);
    } catch (reason) {
      setError(reason.message);
      setBusy("");
    }
  };

  const remove = async (request) => {
    if (!window.confirm(`Delete the draft “${request.jobTitle || "Untitled request"}”? This cannot be undone.`)) return;
    setBusy(request._id);
    try {
      await referralApi.remove(request._id);
      load();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy("");
    }
  };

  const limits = data?.limits;
  const full = limits && limits.waiting >= limits.maxWaiting;

  return (
    <PageShell user={user}>
      <div className="rr-page">
        <div className="rr-hero">
          <div>
            <p className="rr-eyebrow">Referral requests</p>
            <h1>Ask a verified employee for a referral</h1>
            <p className="rr-lede">
              Send one short, complete request instead of a long message: the job, your resume, one project and two short
              answers. Referrers see exactly what you see in the preview.
            </p>
          </div>
          <div className="rr-hero-side">
            {limits && <WaitingMeter waiting={limits.waiting} maxWaiting={limits.maxWaiting} />}
            <div className="rr-hero-buttons">
              <a className="rr-button" href="/referrals/tracker">
                <Icon name="chart" className="rr-icon rr-icon--small" /> Application tracker
              </a>
              <a className="rr-button rr-button--primary" href="/referrals/new">
                <Icon name="plus" /> New request
              </a>
            </div>
            {full && <p className="rr-hint">You can still write drafts. Send them once a request is answered.</p>}
          </div>
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>

        <div className="rr-tabs" role="tablist" aria-label="Filter requests">
          {TABS.map((item) => (
            <button
              key={item.id || "all"}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`rr-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => chooseTab(item.id)}
            >
              {item.label}
              {limits && item.id === "draft" && <span className="rr-tab-count">{limits.drafts}</span>}
              {limits && item.id === "sent" && <span className="rr-tab-count">{limits.waiting}</span>}
            </button>
          ))}
        </div>

        {!data && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {data && data.requests.length === 0 && (
          <div className="rr-empty">
            {tab ? (
              <p>No {{ draft: "drafts", sent: "waiting requests", answered: "answered requests" }[tab]} right now.</p>
            ) : (
              <>
                <h2>No requests yet</h2>
                <ol className="rr-howto">
                  <li>
                    <strong>Pick a referrer.</strong> Choose a company and one of its verified employees.
                  </li>
                  <li>
                    <strong>Describe the job.</strong> Paste the title and description, and the link if there is one.
                  </li>
                  <li>
                    <strong>Show yourself.</strong> Your resume PDF, one project, your start date and two short answers.
                  </li>
                </ol>
                <a className="rr-button rr-button--primary" href="/referrals/new">
                  Write your first request
                </a>
              </>
            )}
          </div>
        )}

        {data && data.requests.length > 0 && (
          <ul className="rr-list">
            {data.requests.map((request) => {
              const draft = request.status === "draft";
              const href = draft ? `/referrals/${request._id}/edit` : `/referrals/${request._id}`;
              return (
                <li key={request._id} className={`rr-row ${draft ? "rr-row--draft" : ""}`}>
                  <div className="rr-row-who">
                    {request.referrer ? <Avatar name={request.referrer.fullName} /> : <span className="rr-avatar rr-avatar--empty" />}
                  </div>
                  <div className="rr-row-main">
                    <a className="rr-row-title rr-stretch" href={href}>
                      {request.jobTitle || "Untitled request"}
                    </a>
                    <p className="rr-row-sub">
                      {request.company?.name || "No company yet"}
                      {request.referrer && <> · to {request.referrer.fullName}</>}
                    </p>
                    <p className="rr-row-meta">
                      <StatusChip status={request.status} />
                      {request.result && <StatusChip status={request.result} />}
                      <span>
                        {draft
                          ? request.missing.length
                            ? `${request.missing.length} thing${request.missing.length === 1 ? "" : "s"} left`
                            : "Ready to send"
                          : request.decision
                            ? `${request.decision.outcome === "referred" ? "Referred" : "Not referred"} ${formatDate(request.decision.decidedAt)}`
                            : request.status === "expired"
                            ? `Expired ${formatDate(request.expiredAt)}`
                            : request.answeredAt
                              ? `${request.status === "accepted" ? "Accepted" : "Declined"} ${formatDate(request.answeredAt)}`
                              : `Sent ${formatDate(request.sentAt)} · expires ${expiresIn(request.expiresAt)}`}
                      </span>
                      {draft && <span className="rr-row-date">Edited {formatDate(request.updatedAt)}</span>}
                    </p>
                  </div>
                  <div className="rr-row-actions">
                    <a className="rr-button rr-button--small" href={href}>
                      {draft ? (
                        <>
                          <Icon name="edit" className="rr-icon rr-icon--small" /> Continue
                        </>
                      ) : (
                        "View"
                      )}
                    </a>
                    <button
                      type="button"
                      className="rr-icon-button"
                      onClick={() => copy(request)}
                      disabled={busy === request._id}
                      title="Copy for a similar job"
                      aria-label={`Copy “${request.jobTitle || "Untitled request"}” for a similar job`}
                    >
                      <Icon name="copy" className="rr-icon rr-icon--small" />
                    </button>
                    {draft && (
                      <button
                        type="button"
                        className="rr-icon-button rr-icon-button--danger"
                        onClick={() => remove(request)}
                        disabled={busy === request._id}
                        title="Delete draft"
                        aria-label={`Delete draft “${request.jobTitle || "Untitled request"}”`}
                      >
                        <Icon name="trash" className="rr-icon rr-icon--small" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <p className="rr-footnote">
          To keep requests useful for referrers, you can have at most {limits?.maxWaiting ?? 5} requests waiting for an answer,
          and only 1 per company. A request that isn’t answered within 7 days expires; after a decline or expiry you can send it to
          another referrer at the same company.
        </p>
      </div>
    </PageShell>
  );
}
