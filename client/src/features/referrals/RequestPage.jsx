import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import {
  AnswerNote,
  Avatar,
  DecisionNote,
  expiresIn,
  formatDate,
  Icon,
  Notice,
  PacketPreview,
  RESULTS,
  ResultHistory,
  StatusChip,
} from "./ui.jsx";

function emailNote(request) {
  const name = request.referrer?.fullName || "The referrer";
  if (request.emailStatus === "sent") return `It's in ${name}'s referral inbox, and they were emailed about it.`;
  return `It's waiting in ${name}'s referral inbox.`;
}

// After a decline or expiry: send the same request to another referrer at the same company.
function ResendPanel({ request }) {
  const [options, setOptions] = useState(null);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    referralApi
      .resendOptions(request._id)
      .then(setOptions)
      .catch((reason) => setError(reason.message));
  }, [request._id]);

  const resend = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await referralApi.resend(request._id, chosen);
      window.location.assign(`/referrals/${result.request._id}?sent=1`);
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  };

  const company = request.company?.name || "this company";
  const person = options?.referrers.find((referrer) => referrer._id === chosen);
  return (
    <section className="rr-resend" aria-label="Send to another referrer">
      <div>
        <strong>Send it to another referrer at {company}</strong>
        <p>The same request goes to the person you choose, as a new request. You can’t send it to someone who already had it.</p>
      </div>
      <Notice onClose={() => setError("")}>{error}</Notice>
      {!options && !error && <div className="rr-skeleton rr-skeleton--short" />}
      {options && options.referrers.length === 0 && (
        <p className="rr-muted">
          No other referrer at {company} can take it right now: everyone has already had this request or is full for this month.
          You can copy it for a job at another company.
        </p>
      )}
      {options && options.referrers.length > 0 && (
        <>
          <div className="rr-referrer-grid" role="radiogroup" aria-label="Referrer">
            {options.referrers.map((referrer) => (
              <button
                key={referrer._id}
                type="button"
                role="radio"
                aria-checked={chosen === referrer._id}
                className={`rr-referrer ${chosen === referrer._id ? "is-selected" : ""}`}
                onClick={() => setChosen(referrer._id)}
              >
                <Avatar name={referrer.fullName} />
                <span className="rr-referrer-text">
                  <strong>{referrer.fullName}</strong>
                  <span>{referrer.jobTitle || "Employee"}</span>
                  {referrer.team && <span className="rr-referrer-team">{referrer.team} team</span>}
                </span>
              </button>
            ))}
          </div>
          <div className="rr-resend-foot">
            <button type="button" className="rr-button rr-button--primary" onClick={resend} disabled={!chosen || busy}>
              <Icon name="send" className="rr-icon rr-icon--small" />{" "}
              {busy ? "Sending…" : person ? `Send to ${person.fullName.split(" ")[0]}` : "Choose a referrer"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

// Module 3: after being referred, the seeker says what happened next.
function ResultPanel({ request, onSaved }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const choose = async (result) => {
    setBusy(result);
    setError("");
    try {
      const reply = await referralApi.setResult(request._id, result);
      onSaved(reply.request);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="rr-results" aria-label="Your result">
      <div>
        <strong>What happened after the referral?</strong>
        <p>Update this when you hear back. {request.referrer?.fullName?.split(" ")[0] || "Your referrer"} sees your updates too.</p>
      </div>
      <Notice onClose={() => setError("")}>{error}</Notice>
      <div className="rr-quick" role="radiogroup" aria-label="Result">
        {RESULTS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={request.result === key}
            className={`rr-quick-chip ${request.result === key ? "is-on" : ""}`}
            disabled={Boolean(busy) || request.result === key}
            onClick={() => choose(key)}
          >
            {busy === key ? "Saving…" : label}
          </button>
        ))}
      </div>
      <ResultHistory history={request.resultHistory} />
    </section>
  );
}

// /referrals/:id: a sent request, read-only.
export default function RequestPage({ user, id }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [copying, setCopying] = useState(false);
  const justSent = new URLSearchParams(window.location.search).get("sent") === "1";

  useEffect(() => {
    referralApi
      .get(id)
      .then((result) => {
        if (result.request.status === "draft") window.location.replace(`/referrals/${id}/edit`);
        else setRequest(result.request);
      })
      .catch((reason) => setError(reason.status === 404 ? "This request does not exist or is not yours." : reason.message));
  }, [id]);

  const copy = async () => {
    setCopying(true);
    try {
      const result = await referralApi.copy(id);
      window.location.assign(`/referrals/${result.request._id}/edit?copied=1`);
    } catch (reason) {
      setError(reason.message);
      setCopying(false);
    }
  };

  return (
    <PageShell user={user}>
      <div className="rr-page rr-detail">
        <a className="rr-back" href="/referrals">
          <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> All requests
        </a>
        <Notice onClose={() => setError("")}>{error}</Notice>
        {!request && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {request && (
          <>
            {justSent && (
              <div className="rr-sent-banner" role="status">
                <span className="rr-sent-icon">
                  <Icon name="send" />
                </span>
                <div>
                  <strong>Request sent to {request.referrer?.fullName}</strong>
                  <p>{emailNote(request)} You can follow it from your requests list.</p>
                </div>
              </div>
            )}

            <header className="rr-detail-head">
              <div>
                <p className="rr-eyebrow">{request.company?.name}</p>
                <h1>{request.jobTitle}</h1>
                <p className="rr-detail-meta">
                  <StatusChip status={request.status} />
                  <span>
                    <Icon name="clock" className="rr-icon rr-icon--tiny" /> Sent {formatDate(request.sentAt)}
                  </span>
                  {request.status === "sent" && request.expiresAt && (
                    <span className="rr-expires">Expires {expiresIn(request.expiresAt)} if not answered</span>
                  )}
                  {!justSent && request.status === "sent" && <span>{emailNote(request)}</span>}
                </p>
              </div>
              <button type="button" className="rr-button" onClick={copy} disabled={copying}>
                <Icon name="copy" className="rr-icon rr-icon--small" />{" "}
                {copying ? "Copying…" : "Copy for a similar job"}
              </button>
            </header>

            {request.resentFrom && (
              <p className="rr-footnote rr-resent-note">
                Sent again after <a href={`/referrals/${request.resentFrom}`}>an earlier request</a> to another referrer was declined or expired.
              </p>
            )}

            <AnswerNote request={request} viewer="seeker" />
            <DecisionNote request={request} viewer="seeker" />
            {request.status === "referred" && <ResultPanel request={request} onSaved={setRequest} />}

            {(request.status === "declined" || request.status === "expired") && <ResendPanel request={request} />}

            <PacketPreview request={request} seekerName={user.fullName} />
            <p className="rr-footnote">Sent requests can’t be edited. To ask again for a similar job, copy this one.</p>
          </>
        )}
      </div>
    </PageShell>
  );
}
