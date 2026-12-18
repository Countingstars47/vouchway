import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { formatDate, formatRate, Icon, Notice, StatusChip } from "./ui.jsx";

// What each change is called on the timeline.
const STEP_LABELS = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  referred: "Referred",
  not_referred: "Not referred",
  interviewing: "Interviewing",
  offer: "Offer",
  hired: "Hired",
  not_selected: "Not selected",
};
const STEP_TONE = {
  declined: "bad",
  not_referred: "bad",
  expired: "muted",
  not_selected: "muted",
  accepted: "good",
  offer: "good",
  referred: "referred",
  hired: "referred",
  sent: "waiting",
  interviewing: "waiting",
};

const FILTERS = [
  ["", "All"],
  ["open", "In progress"],
  ["referred", "Referred"],
  ["closed", "Closed"],
];
// "In progress": draft, waiting, accepted (no decision yet). "Closed": declined, expired, not referred.
const IN_FILTER = {
  open: ["draft", "sent", "accepted"],
  referred: ["referred"],
  closed: ["declined", "expired", "not_referred"],
};

function Rate({ label, value, detail }) {
  return (
    <div className="rr-stat rr-stat--rate">
      <span>{label}</span>
      <strong>{formatRate(value)}</strong>
      <small>{detail}</small>
    </div>
  );
}

function Timeline({ steps }) {
  return (
    <ol className="rr-timeline">
      {steps.map((step, index) => (
        <li key={`${step.status}-${index}`} className={`rr-timeline-step rr-tone--${STEP_TONE[step.status] || "draft"}`}>
          <span className="rr-timeline-dot" aria-hidden="true" />
          <strong>{STEP_LABELS[step.status]}</strong>
          <time dateTime={step.at}>{formatDate(step.at, false)}</time>
        </li>
      ))}
    </ol>
  );
}

// /referrals/tracker: the seeker's Application Tracker (Module 3).
export default function TrackerPage({ user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    referralApi
      .tracker()
      .then(setData)
      .catch((reason) => setError(reason.message));
  }, []);

  const s = data?.summary;
  const shown = data ? data.requests.filter((request) => !filter || IN_FILTER[filter].includes(request.status)) : [];

  return (
    <PageShell user={user}>
      <div className="rr-page">
        <a className="rr-back" href="/referrals">
          <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> Referral requests
        </a>
        <div className="rr-hero">
          <div>
            <p className="rr-eyebrow">Application tracker</p>
            <h1>Where your requests stand</h1>
            <p className="rr-lede">
              Every request with each change and its date. After you’re referred, update what happened next on the request so
              your numbers stay right.
            </p>
          </div>
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>
        {!data && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {s && (
          <section className="rr-stats" aria-label="Summary">
            <div className="rr-stat">
              <span>Requests sent</span>
              <strong>{s.sent}</strong>
              <small>
                {s.waiting} waiting · {s.drafts} draft{s.drafts === 1 ? "" : "s"}
              </small>
            </div>
            <Rate
              label="Acceptance rate"
              value={s.acceptanceRate}
              detail={`${s.accepted} accepted of ${s.accepted + s.declined + s.expired} answered or expired`}
            />
            <Rate label="Referral rate" value={s.referralRate} detail={`${s.referred} referred of ${s.accepted} accepted`} />
            <div className="rr-stat">
              <span>After referrals</span>
              <strong>{s.interviews}</strong>
              <small>
                interview{s.interviews === 1 ? "" : "s"} · {s.offers} offer{s.offers === 1 ? "" : "s"} · {s.hires} hired
              </small>
            </div>
          </section>
        )}

        {data && (
          <>
            <div className="rr-tabs rr-tabs--wrap" role="tablist" aria-label="Filter requests">
              {FILTERS.map(([id, label]) => (
                <button
                  key={id || "all"}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  className={`rr-tab ${filter === id ? "is-active" : ""}`}
                  onClick={() => setFilter(id)}
                >
                  {label}
                  <span className="rr-tab-count">
                    {id ? data.requests.filter((request) => IN_FILTER[id].includes(request.status)).length : data.requests.length}
                  </span>
                </button>
              ))}
            </div>

            {shown.length === 0 && (
              <div className="rr-empty">
                <p>{data.requests.length ? "No requests here." : "No requests yet. Send your first one to see it on the tracker."}</p>
                {!data.requests.length && (
                  <a className="rr-button rr-button--primary" href="/referrals/new">
                    Write a request
                  </a>
                )}
              </div>
            )}

            <ul className="rr-list">
              {shown.map((request) => {
                const href = request.status === "draft" ? `/referrals/${request._id}/edit` : `/referrals/${request._id}`;
                return (
                  <li key={request._id} className="rr-track">
                    <div className="rr-track-head">
                      <div>
                        <a className="rr-row-title" href={href}>
                          {request.jobTitle || "Untitled request"}
                        </a>
                        <p className="rr-row-sub">
                          {request.company?.name || "No company yet"}
                          {request.referrer && <> · {request.referrer.fullName}</>}
                        </p>
                      </div>
                      <div className="rr-track-chips">
                        <StatusChip status={request.status} />
                        {request.result && <StatusChip status={request.result} />}
                      </div>
                    </div>
                    <Timeline steps={request.timeline} />
                  </li>
                );
              })}
            </ul>

            <p className="rr-footnote">
              Acceptance rate: accepted requests divided by requests that were accepted, declined or expired. Referral rate:
              referred requests divided by accepted requests.
            </p>
          </>
        )}
      </div>
    </PageShell>
  );
}
