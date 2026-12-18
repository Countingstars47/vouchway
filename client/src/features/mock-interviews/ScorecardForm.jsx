import { useState } from "react";
import { mockApi } from "./api.js";
import { MARK_FIELDS, MARKS, Notice } from "./ui.jsx";

const NOTE_MIN = 10;
const NOTE_MAX = 1000;

// The referrer's scorecard: three marks from 1 to 5, what to improve, and "Would you refer this person?".
export default function ScorecardForm({ interview, onSaved }) {
  const [marks, setMarks] = useState({ problemSolving: 0, codeQuality: 0, communication: 0 });
  const [note, setNote] = useState("");
  const [wouldRefer, setWouldRefer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = interview.seeker.fullName.split(" ")[0];

  const trimmed = note.trim();
  const problem = Object.values(marks).some((value) => !value)
    ? "Give every mark."
    : trimmed.length < NOTE_MIN
      ? `Write what ${name} should work on (at least ${NOTE_MIN} characters).`
      : wouldRefer === null
        ? "Answer “Would you refer this person?”"
        : "";

  const submit = async (event) => {
    event.preventDefault();
    if (problem) return;
    setBusy(true);
    setError("");
    try {
      const result = await mockApi.scorecard(interview._id, { ...marks, note: trimmed, wouldRefer });
      onSaved(result.interview);
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  };

  return (
    <form className="mi-panel mi-scorecard-form" id="scorecard" onSubmit={submit}>
      <header className="mi-panel-head">
        <h2>Scorecard for {interview.seeker.fullName}</h2>
        <span className="mi-faint">They see it on their Mock Interviews page and by email. It can’t be changed after sending.</span>
      </header>

      {MARK_FIELDS.map(([field, label, hint]) => (
        <fieldset key={field} className="mi-mark-row">
          <legend>
            <strong>{label}</strong>
            <span className="mi-faint">{hint}</span>
          </legend>
          <div className="mi-mark-buttons" role="radiogroup" aria-label={label}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={marks[field] === value}
                className={`mi-mark ${marks[field] === value ? "is-on" : ""}`}
                onClick={() => setMarks((current) => ({ ...current, [field]: value }))}
              >
                <strong>{value}</strong>
                <span>{MARKS[value]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      <label className="mi-note-field">
        <strong>What should {name} work on?</strong>
        <span className="mi-faint">The part that helps most. Be specific: one or two things they can practise.</span>
        <textarea
          className="mi-input"
          rows={4}
          maxLength={NOTE_MAX}
          value={note}
          placeholder="e.g. Explain your approach before you start typing, and test the empty input. Your two-pointer idea was right; practise writing it without off-by-one errors."
          onChange={(event) => setNote(event.target.value)}
        />
        <span className="mi-counter">
          {trimmed.length} / {NOTE_MAX}
        </span>
      </label>

      <fieldset className="mi-mark-row">
        <legend>
          <strong>Would you refer this person?</strong>
          <span className="mi-faint">If yes, they can send you a referral request straight from the scorecard.</span>
        </legend>
        <div className="mi-yesno" role="radiogroup" aria-label="Would you refer this person?">
          <button type="button" role="radio" aria-checked={wouldRefer === true} className={`mi-pill ${wouldRefer === true ? "is-on" : ""}`} onClick={() => setWouldRefer(true)}>
            Yes
          </button>
          <button type="button" role="radio" aria-checked={wouldRefer === false} className={`mi-pill ${wouldRefer === false ? "is-on" : ""}`} onClick={() => setWouldRefer(false)}>
            Not yet
          </button>
        </div>
      </fieldset>

      <Notice onClose={() => setError("")}>{error}</Notice>
      <div className="mi-form-foot">
        {problem && <span className="mi-faint">{problem}</span>}
        <button type="submit" className="pb-btn pb-btn--primary pb-btn--large" disabled={busy || Boolean(problem)}>
          {busy ? "Sending…" : "Send scorecard"}
        </button>
      </div>
    </form>
  );
}
