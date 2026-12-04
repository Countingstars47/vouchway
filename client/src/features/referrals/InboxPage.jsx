import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { Avatar, daysAgo, formatDate, Notice, StatusChip } from "./ui.jsx";

const TABS = [
  { id: "sent", label: "Waiting" },
  { id: "accepted", label: "Accepted" },
  { id: "declined", label: "Declined" },
];

function readTab() {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((item) => item.id === tab) ? tab : "sent";
}

// /referrals/inbox: referral requests sent to this referrer.
export default function InboxPage({ user }) {
  const [tab, setTab] = useState(readTab);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    referralApi
      .inbox(tab)
      .then((result) => active && setData(result))
      .catch((reason) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [tab]);

  const chooseTab = (id) => {
    setTab(id);
    setData(null);
    window.history.replaceState(null, "", id === "sent" ? "/referrals/inbox" : `/referrals/inbox?tab=${id}`);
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
              Job seekers who want a referral at your company send you one short request: the job, their
              resume, a project and two answers. Accept it if you can refer them, or decline with a short reason so they can ask
              someone else.
            </p>
          </div>
          {counts && (
            <div className="rr-inbox-stat" aria-label={`${counts.sent} waiting for your answer`}>
              <strong>{counts.sent}</strong>
              <span>waiting for your answer</span>
            </div>
          )}
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>

        <div className="rr-tabs" role="tablist" aria-label="Filter requests">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`rr-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => chooseTab(item.id)}
            >
              {item.label}
              {counts && <span className="rr-tab-count">{counts[item.id]}</span>}
            </button>
          ))}
        </div>

        {!data && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {data && data.requests.length === 0 && (
          <div className="rr-empty">
            <p>
              {tab === "sent"
                ? "Nothing waiting. When a job seeker asks you for a referral, it shows up here."
                : `No ${tab} requests yet.`}
            </p>
          </div>
        )}

        {data && data.requests.length > 0 && (
          <ul className="rr-list">
            {data.requests.map((request) => (
              <li key={request._id} className="rr-row">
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
                    <span>
                      {request.status === "sent"
                        ? `Sent ${daysAgo(request.sentAt)}`
                        : `Answered ${formatDate(request.answeredAt)}`}
                    </span>
                    <span className="rr-row-date">Can join from {formatDate(request.earliestStartDate)}</span>
                  </p>
                </div>
                <div className="rr-row-actions">
                  <a className={`rr-button rr-button--small ${request.status === "sent" ? "rr-button--primary" : ""}`} href={`/referrals/inbox/${request._id}`}>
                    {request.status === "sent" ? "Review" : "View"}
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
