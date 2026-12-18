import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { Avatar, daysAgo, expiresIn, formatDate, Icon, Notice, ResumeThumb, StatusChip } from "./ui.jsx";

const TABS = [
  { id: "sent", label: "Waiting" },
  { id: "accepted", label: "Accepted" },
  { id: "declined", label: "Declined" },
  { id: "expired", label: "Expired" },
  { id: "all", label: "All" },
];

const EMPTY = {
  sent: "Nothing waiting. When a job seeker asks you for a referral, it shows up here.",
  accepted: "No accepted requests yet. After accepting, record here whether you referred them.",
  declined: "No declined requests yet.",
  expired: "No expired requests. Requests expire when they aren't answered within 7 days.",
  all: "No requests yet.",
};

function readUrl() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab");
  return { tab: TABS.some((item) => item.id === tab) ? tab : "sent", q: params.get("q") || "" };
}

function writeUrl(tab, q) {
  const params = new URLSearchParams();
  if (tab !== "sent") params.set("tab", tab);
  if (q.trim()) params.set("q", q.trim());
  const query = params.toString();
  window.history.replaceState(null, "", `/referrals/inbox${query ? `?${query}` : ""}`);
}

function rowDate(request) {
  if (request.status === "sent") return `Sent ${daysAgo(request.sentAt)} · expires ${expiresIn(request.expiresAt)}`;
  if (request.decision) return `${request.decision.outcome === "referred" ? "Referred" : "Not referred"} ${formatDate(request.decision.decidedAt)}`;
  if (request.status === "expired") return `Expired ${formatDate(request.expiredAt)}`;
  return `Answered ${formatDate(request.answeredAt)}`;
}

// "3 of 5 requests this month", with a small form to change the limit.
function MonthlyLimit({ month, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(month.limit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await referralApi.saveSettings(Number(value));
      onSaved(result);
      setEditing(false);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  };

  const used = Math.min(month.received, month.limit);
  return (
    <div className={`rr-month ${month.full ? "is-full" : ""}`}>
      <div className="rr-month-head">
        <strong>
          {month.received} of {month.limit}
        </strong>
        <span>requests this month</span>
      </div>
      <div className="rr-month-bar" aria-hidden="true">
        <span style={{ width: `${(used / month.limit) * 100}%` }} />
      </div>
      <p className="rr-month-note">
        {month.full
          ? "You're full for this month, so job seekers don't see you in the referrer list until next month."
          : "When you reach your limit, you're hidden from the referrer list until next month."}
      </p>
      {!editing ? (
        <button
          type="button"
          className="rr-text-button"
          onClick={() => {
            setValue(month.limit);
            setEditing(true);
          }}
        >
          Change monthly limit
        </button>
      ) : (
        <form className="rr-month-form" onSubmit={save}>
          <label htmlFor="rr-monthly-limit">Requests per month</label>
          <input
            id="rr-monthly-limit"
            className="rr-input"
            type="number"
            min={1}
            max={20}
            step={1}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <button type="submit" className="rr-button rr-button--small rr-button--primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" className="rr-button rr-button--small rr-button--quiet" onClick={() => setEditing(false)} disabled={busy}>
            Cancel
          </button>
          {error && <p className="rr-field-error">{error}</p>}
        </form>
      )}
    </div>
  );
}

// /referrals/inbox: referral requests sent to this referrer, newest first.
export default function InboxPage({ user }) {
  const [{ tab, q: initialQ }] = useState(readUrl);
  const [status, setStatus] = useState(tab);
  const [search, setSearch] = useState(initialQ);
  const [query, setQuery] = useState(initialQ); // the search actually sent, a moment after typing stops
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    writeUrl(status, query);
    referralApi
      .inbox(status, query)
      .then((result) => active && setData(result))
      .catch((reason) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [status, query]);

  const chooseTab = (id) => {
    if (id === status) return;
    setStatus(id);
    setData(null);
  };

  const counts = data?.counts;

  return (
    <PageShell user={user}>
      <div className="rr-page">
        <div className="rr-hero">
          <div>
            <p className="rr-eyebrow">Referral inbox</p>
            <h1>Requests for a referral</h1>
            <p className="rr-lede">
              Job seekers who want a referral at your company send you one short request: the job, their resume, a project and
              two answers. Accept it to share contact details, or decline with a quick reason so they can ask someone else.
              Requests you don’t answer within 7 days expire.
            </p>
          </div>
          <div className="rr-hero-side">
            <a className="rr-button" href="/referrals/inbox/stats">
              <Icon name="chart" className="rr-icon rr-icon--small" /> Your referral stats
            </a>
            {data?.month && (
              <MonthlyLimit
                key={data.month.limit}
                month={data.month}
                onSaved={(month) => setData((current) => ({ ...current, month }))}
              />
            )}
          </div>
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>

        <div className="rr-inbox-tools">
          <div className="rr-tabs" role="tablist" aria-label="Filter by status">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={status === item.id}
                className={`rr-tab ${status === item.id ? "is-active" : ""}`}
                onClick={() => chooseTab(item.id)}
              >
                {item.label}
                {counts && <span className="rr-tab-count">{counts[item.id]}</span>}
                {counts && item.id === "accepted" && counts.toDecide > 0 && (
                  <span className="rr-tab-flag" title="Accepted, outcome not recorded yet">
                    {counts.toDecide} to record
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="rr-search rr-inbox-search">
            <Icon name="search" className="rr-icon rr-icon--small" />
            <label htmlFor="rr-inbox-search" className="rr-sr-only">
              Search by job title
            </label>
            <input
              id="rr-inbox-search"
              type="search"
              placeholder="Search by job title"
              maxLength={80}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {!data && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {data && data.requests.length === 0 && (
          <div className="rr-empty">
            <p>{query.trim() ? `No requests with “${query.trim()}” in the job title.` : EMPTY[status]}</p>
          </div>
        )}

        {data && data.requests.length > 0 && (
          <ul className="rr-list">
            {data.requests.map((request) => (
              <li key={request._id} className="rr-row rr-row--inbox">
                <div className="rr-row-who">
                  <Avatar name={request.seeker?.fullName} />
                </div>
                <div className="rr-row-main">
                  <a className="rr-row-title rr-stretch" href={`/referrals/inbox/${request._id}`}>
                    {request.jobTitle}
                  </a>
                  <p className="rr-row-sub">
                    from {request.seeker?.fullName}
                    {request.seeker?.headline && <> · {request.seeker.headline}</>}
                  </p>
                  <p className="rr-row-meta">
                    <StatusChip status={request.status} forReferrer />
                    <span>{rowDate(request)}</span>
                    {request.status === "declined" && request.declineReasonLabel && (
                      <span className="rr-row-date">{request.declineReasonLabel}</span>
                    )}
                    {request.result && <StatusChip status={request.result} />}
                  </p>
                </div>
                <div className="rr-row-resume">
                  <ResumeThumb resume={request.resume} filePath={`/referrals/inbox/${request._id}/resume`} />
                </div>
                <div className="rr-row-actions">
                  <a
                    className={`rr-button rr-button--small ${request.status === "sent" || request.status === "accepted" ? "rr-button--primary" : ""}`}
                    href={`/referrals/inbox/${request._id}`}
                  >
                    {request.status === "sent" ? "Review" : request.status === "accepted" ? "Record outcome" : "View"}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageShell>
  );
}
