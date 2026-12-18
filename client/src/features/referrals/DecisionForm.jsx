import { useState } from "react";
import { referralApi } from "./api.js";
import { Icon, LIMITS, NOT_REFERRED_REASONS, Notice, REFERRAL_METHODS } from "./ui.jsx";

const NOTE_MAX = 500;
const REFERRAL_ID_MAX = 100;

// Module 3, Referral Decision & Feedback: after accepting, the referrer records what happened.
export default function DecisionForm({ request, onSaved }) {
  const [outcome, setOutcome] = useState(""); // "referred" or "not_referred"
  const [method, setMethod] = useState("");
  const [referralId, setReferralId] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const firstName = request.seeker?.fullName?.split(" ")[0] || "them";

  const trimmed = note.trim();
  const referred = outcome === "referred";
  const problem = !outcome
    ? 'Choose "Referred" or "Not referred".'
    : referred && !method
      ? "Choose how you referred them."
      : !referred && !reason
        ? "Choose a reason."
        : !referred && reason === "other" && trimmed.length < LIMITS.otherReasonMin
          ? `Write the reason (at least ${LIMITS.otherReasonMin} characters).`
          : trimmed.length > NOTE_MAX
            ? `Keep the note to ${NOTE_MAX} characters.`
            : "";

  const choose = (next) => {
    setOutcome(next);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (problem) return;
    setBusy(true);
    setError("");
    try {
      const body = referred ? { outcome, method, referralId, note } : { outcome, reason, note };
      const result = await referralApi.decide(request._id, body);
      onSaved(result.request);
    } catch (failure) {
      setError(failure.message);
      // Already recorded in another tab: show what was saved.
      if (failure.status === 409) referralApi.inboxGet(request._id).then((result) => onSaved(result.request)).catch(() => {});
      setBusy(false);
    }
  };

  return (
    <section className="rr-decide rr-decision" aria-label="What happened">
      <form className="rr-decide-form" onSubmit={submit}>
        <div>
          <strong>What happened with {firstName}’s referral?</strong>
          <p>
            {firstName} sees your answer on the request and gets it by email. If you don’t refer them, a reason and a short note
            help them improve.
          </p>
        </div>
        <Notice onClose={() => setError("")}>{error}</Notice>

        <div className="rr-outcomes" role="radiogroup" aria-label="Outcome">
          <button type="button" role="radio" aria-checked={referred} className={`rr-outcome ${referred ? "is-on" : ""}`} onClick={() => choose("referred")}>
            <Icon name="send" className="rr-icon rr-icon--small" /> Referred
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={outcome === "not_referred"}
            className={`rr-outcome rr-outcome--no ${outcome === "not_referred" ? "is-on" : ""}`}
            onClick={() => choose("not_referred")}
          >
            <Icon name="alert" className="rr-icon rr-icon--small" /> Not referred
          </button>
        </div>

        {referred && (
          <>
            <fieldset className="rr-reasons">
              <legend className="rr-label">How did you refer them?</legend>
              <div className="rr-quick" role="radiogroup" aria-label="How">
                {REFERRAL_METHODS.map(([key, label]) => (
                  <button key={key} type="button" role="radio" aria-checked={method === key} className={`rr-quick-chip ${method === key ? "is-on" : ""}`} onClick={() => setMethod(key)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <label htmlFor="rr-referral-id" className="rr-label">
              Referral ID <span className="rr-optional">optional, if the company gave you one</span>
            </label>
            <input
              id="rr-referral-id"
              className="rr-input"
              value={referralId}
              maxLength={REFERRAL_ID_MAX}
              placeholder="e.g. REF-2026-0042"
              onChange={(event) => setReferralId(event.target.value)}
            />
          </>
        )}

        {outcome === "not_referred" && (
          <fieldset className="rr-reasons">
            <legend className="rr-label">Why not?</legend>
            <div className="rr-quick" role="radiogroup" aria-label="Reason">
              {NOT_REFERRED_REASONS.map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={reason === key} className={`rr-quick-chip ${reason === key ? "is-on" : ""}`} onClick={() => setReason(key)}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {outcome && (
          <>
            <label htmlFor="rr-decision-note" className="rr-label">
              {referred ? `A note for ${firstName}` : reason === "other" ? "Your reason" : `Feedback for ${firstName}`}
              {(referred || reason !== "other") && <span className="rr-optional">optional</span>}
            </label>
            <textarea
              id="rr-decision-note"
              className="rr-input rr-textarea"
              value={note}
              placeholder={
                referred
                  ? "e.g. HR will email you about a coding test within two weeks."
                  : "e.g. Needs more SQL experience: joins and indexes come up a lot in our interviews."
              }
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="rr-decide-foot">
              <span className={`rr-counter ${trimmed.length > NOTE_MAX ? "is-over" : ""}`}>
                {trimmed.length} / {NOTE_MAX}
              </span>
              <div className="rr-decide-buttons">
                <button type="submit" className={`rr-button ${referred ? "rr-button--primary" : "rr-button--danger-solid"}`} disabled={busy || Boolean(problem)}>
                  {busy ? "Saving…" : referred ? "Save: referred" : "Save: not referred"}
                </button>
              </div>
            </div>
            {problem && <p className="rr-field-hint">{problem}</p>}
          </>
        )}
      </form>
    </section>
  );
}
