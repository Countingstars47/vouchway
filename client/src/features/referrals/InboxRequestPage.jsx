import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { AnswerNote, daysAgo, formatDate, Icon, LIMITS, Notice, PacketPreview, StatusChip } from "./ui.jsx";

const QUICK_REASONS = [
  "The role has already been filled.",
  "This job needs more experience than your profile shows.",
  "I don't work closely enough with this team to refer you.",
  "Your profile doesn't match this job description well.",
];

// /referrals/inbox/:id: one request sent to this referrer, with Accept / Decline.
export default function InboxRequestPage({ user, id }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState(""); // "", "accept" or "decline"
  const [message, setMessage] = useState("");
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
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = mode === "accept" ? await referralApi.accept(id, message) : await referralApi.decline(id, message);
      setRequest(result.request);
      setMode("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (reason) {
      setError(reason.message);
      // Someone already answered it (another tab): show the latest state.
      if (reason.status === 409) referralApi.inboxGet(id).then((result) => setRequest(result.request)).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const trimmed = message.trim();
  const reasonTooShort = mode === "decline" && trimmed.length < LIMITS.declineReasonMin;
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
                </p>
              </div>
            </header>

            <AnswerNote request={request} viewer="referrer" />

            {request.status === "sent" && (
              <section className="rr-decide" aria-label="Your answer">
                {!mode && (
                  <>
                    <div>
                      <strong>Can you refer {firstName} for this job?</strong>
                      <p>Read the request and the resume below, then answer. {firstName} will see your answer.</p>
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
                    <label htmlFor="rr-response" className="rr-label">
                      {mode === "accept" ? `A note for ${firstName}` : `Why are you declining?`}
                      {mode === "accept" && <span className="rr-optional">optional</span>}
                    </label>
                    {mode === "decline" && (
                      <div className="rr-quick" aria-label="Common reasons">
                        {QUICK_REASONS.map((reason) => (
                          <button key={reason} type="button" className={`rr-quick-chip ${message === reason ? "is-on" : ""}`} onClick={() => setMessage(reason)}>
                            {reason}
                          </button>
                        ))}
                      </div>
                    )}
                    <textarea
                      id="rr-response"
                      className="rr-input rr-textarea"
                      value={message}
                      autoFocus
                      placeholder={
                        mode === "accept"
                          ? "e.g. I've submitted you in our referral portal. HR should email you within a week."
                          : "A short, kind reason helps them ask the right person next."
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
                          disabled={busy || reasonTooShort || tooLong}
                        >
                          {busy ? "Saving…" : mode === "accept" ? "Accept request" : "Decline request"}
                        </button>
                      </div>
                    </div>
                    {reasonTooShort && trimmed.length > 0 && (
                      <p className="rr-field-hint">At least {LIMITS.declineReasonMin} characters.</p>
                    )}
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
