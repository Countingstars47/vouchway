import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import DecisionForm from "./DecisionForm.jsx";
import {
  AnswerNote,
  daysAgo,
  DecisionNote,
  DECLINE_REASONS,
  expiresIn,
  formatDate,
  Icon,
  LIMITS,
  Notice,
  PacketPreview,
  ResultHistory,
  StatusChip,
} from "./ui.jsx";

// /referrals/inbox/:id: one request sent to this referrer, with Accept / Decline.
export default function InboxRequestPage({ user, id }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState(""); // "", "accept" or "decline"
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState(""); // decline reason key
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    referralApi
      .inboxGet(id)
      .then((result) => setRequest(result.request))
      .catch((reason) => setError(reason.status === 404 ? "This request does not exist or was not sent to you." : reason.message));
  }, [id]);

  const choose = (next) => {
    setMode(next);
    setMessage("");
    setReason("");
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = mode === "accept" ? await referralApi.accept(id, message) : await referralApi.decline(id, reason, message);
      setRequest(result.request);
      setMode("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (failure) {
      setError(failure.message);
      // Already answered (another tab) or expired: show the latest state.
      if (failure.status === 409) referralApi.inboxGet(id).then((result) => setRequest(result.request)).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const trimmed = message.trim();
  const needsReason = mode === "decline" && !reason;
  const otherTooShort = mode === "decline" && reason === "other" && trimmed.length < LIMITS.otherReasonMin;
  const tooLong = trimmed.length > LIMITS.responseMax;
  const firstName = request?.seeker?.fullName.split(" ")[0] || "them";

  return (
    <PageShell user={user}>
      <div className="rr-page rr-detail">
        <a className="rr-back" href="/referrals/inbox">
          <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> Referral inbox
        </a>
        <Notice onClose={() => setError("")}>{error}</Notice>
        {!request && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {request && (
          <>
            <header className="rr-detail-head">
              <div>
                <p className="rr-eyebrow">Referral request from {request.seeker?.fullName}</p>
                <h1>{request.jobTitle}</h1>
                <p className="rr-detail-meta">
                  <StatusChip status={request.status} forReferrer />
                  <span>
                    <Icon name="clock" className="rr-icon rr-icon--tiny" /> Sent {daysAgo(request.sentAt)} ({formatDate(request.sentAt)})
                  </span>
                  {request.status === "sent" && request.expiresAt && (
                    <span className="rr-expires">Expires {expiresIn(request.expiresAt)} if not answered</span>
                  )}
                </p>
              </div>
            </header>

            <AnswerNote request={request} viewer="referrer" />
            {["accepted", "referred", "not_referred"].includes(request.status) && request.seeker?._id && (
              <p className="rr-footnote">
                Want to see how {firstName} codes first?{" "}
                <a href={`/mock-interviews/new?seeker=${request.seeker._id}&request=${request._id}`}>Invite them to a mock interview</a>
              </p>
            )}

            {request.status === "accepted" && <DecisionForm request={request} onSaved={setRequest} />}
            <DecisionNote request={request} viewer="referrer" />
            {request.status === "referred" && (
              <section className="rr-results" aria-label={`${firstName}'s updates`}>
                <strong>{firstName}’s updates</strong>
                {request.resultHistory.length ? (
                  <ResultHistory history={request.resultHistory} />
                ) : (
                  <p className="rr-muted">No update yet. {firstName} adds one when they hear back (interview, offer, hired or not selected).</p>
                )}
              </section>
            )}

            {request.status === "sent" && (
              <section className="rr-decide" aria-label="Your answer">
                {!mode && (
                  <>
                    <div>
                      <strong>Can you refer {firstName} for this job?</strong>
                      <p>
                        Read the request and the resume below, then answer. If you accept, you and {firstName} see each other’s email
                        and phone number. {firstName} gets an email either way.
                      </p>
                    </div>
                    <div className="rr-decide-buttons">
                      <button type="button" className="rr-button rr-button--danger" onClick={() => choose("decline")}>
                        Decline
                      </button>
                      <button type="button" className="rr-button rr-button--primary" onClick={() => choose("accept")}>
                        <Icon name="check" className="rr-icon rr-icon--small" /> Accept
                      </button>
                    </div>
                  </>
                )}

                {mode && (
                  <form className="rr-decide-form" onSubmit={submit}>
                    {mode === "decline" && (
                      <fieldset className="rr-reasons">
                        <legend className="rr-label">Why are you declining?</legend>
                        <div className="rr-quick" role="radiogroup" aria-label="Reason">
                          {DECLINE_REASONS.map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              role="radio"
                              aria-checked={reason === key}
                              className={`rr-quick-chip ${reason === key ? "is-on" : ""}`}
                              onClick={() => setReason(key)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}
                    <label htmlFor="rr-response" className="rr-label">
                      {mode === "accept" ? `A note for ${firstName}` : reason === "other" ? "Your reason" : `A note for ${firstName}`}
                      {(mode === "accept" || reason !== "other") && <span className="rr-optional">optional</span>}
                    </label>
                    <textarea
                      id="rr-response"
                      className="rr-input rr-textarea"
                      value={message}
                      autoFocus
                      placeholder={
                        mode === "accept"
                          ? "e.g. I've submitted you in our referral portal. HR should email you within a week."
                          : reason === "other"
                          ? "Tell them briefly why, so they can ask the right person next."
                          : "e.g. Try someone in the QA team, they are hiring."
                      }
                      onChange={(event) => setMessage(event.target.value)}
                    />
                    <div className="rr-decide-foot">
                      <span className={`rr-counter ${tooLong ? "is-over" : ""}`}>
                        {trimmed.length} / {LIMITS.responseMax}
                      </span>
                      <div className="rr-decide-buttons">
                        <button type="button" className="rr-button rr-button--quiet" onClick={() => choose("")} disabled={busy}>
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className={`rr-button ${mode === "accept" ? "rr-button--primary" : "rr-button--danger-solid"}`}
                          disabled={busy || needsReason || otherTooShort || tooLong}
                        >
                          {busy ? "Saving…" : mode === "accept" ? "Accept request" : "Decline request"}
                        </button>
                      </div>
                    </div>
                    {needsReason && <p className="rr-field-hint">Choose a reason.</p>}
                    {otherTooShort && <p className="rr-field-hint">Write at least {LIMITS.otherReasonMin} characters.</p>}
                  </form>
                )}
              </section>
            )}

            <PacketPreview
              request={request}
              seekerName={request.seeker?.fullName}
              resumePath={`/referrals/inbox/${request._id}/resume`}
            />
          </>
        )}
      </div>
    </PageShell>
  );
}
