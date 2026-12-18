import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { mockApi } from "./api.js";
import ScorecardForm from "./ScorecardForm.jsx";
import { DifficultyBadge, formatDay, formatSlot, Icon, Marks, Notice, Person, StatusChip, timeUntil } from "./ui.jsx";
import { roomOpen, useClock } from "./useClock.js";

const LANGUAGE_LABEL = { cpp: "C++", java: "Java", python: "Python", javascript: "JavaScript" };

function endTime(interview) {
  return new Date(interview.endsAt).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
}

function MessageBox({ label, placeholder, busy, onSend, onCancel, danger }) {
  const [message, setMessage] = useState("");
  return (
    <div className="mi-message-box">
      <label>
        <span>{label}</span>
        <textarea className="mi-input" rows={2} maxLength={300} value={message} placeholder={placeholder} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <div className="mi-row-end">
        <button type="button" className="pb-btn" onClick={onCancel} disabled={busy}>
          Back
        </button>
        <button type="button" className={`pb-btn ${danger ? "pb-btn--danger" : "pb-btn--primary"}`} disabled={busy} onClick={() => onSend(message)}>
          {busy ? "Sending…" : "Confirm"}
        </button>
      </div>
    </div>
  );
}

function ScorecardView({ interview }) {
  const { scorecard } = interview;
  const seeker = interview.myRole === "seeker";
  const referrer = interview.referrer;
  return (
    <section className="mi-panel mi-scorecard" id="scorecard" aria-label="Scorecard">
      <header className="mi-panel-head">
        <h2>Scorecard</h2>
        <span className="mi-faint">from {referrer.fullName} · {formatDay(scorecard.submittedAt)}</span>
      </header>
      <div className="mi-score-big">
        <strong>{scorecard.average}</strong>
        <span>/ 5 average</span>
      </div>
      <Marks scorecard={scorecard} />
      <div className="mi-note">
        <span className="mi-label">What to improve</span>
        <p>{scorecard.note}</p>
      </div>
      <div className={`mi-refer mi-refer--${scorecard.wouldRefer ? "yes" : "no"}`}>
        <span className="mi-label">Would {seeker ? "they refer you" : "you refer this person"}?</span>
        <strong>{scorecard.wouldRefer ? "Yes" : "Not yet"}</strong>
        {seeker && scorecard.wouldRefer && referrer.companyId && (
          <a className="pb-btn pb-btn--primary" href={`/referrals/new?company=${referrer.companyId}&referrer=${referrer._id}`}>
            Send {referrer.fullName.split(" ")[0]} a referral request
          </a>
        )}
        {seeker && !scorecard.wouldRefer && <p>Work on the note above, then ask for another mock interview.</p>}
      </div>
    </section>
  );
}

// /mock-interviews/:id
export default function InterviewPage({ user, id }) {
  const [interview, setInterview] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(() => (new URLSearchParams(window.location.search).get("sent") === "1" ? "Invitation sent." : ""));
  const [mode, setMode] = useState(""); // "decline" | "cancel"
  const [busy, setBusy] = useState(false);
  const clock = useClock(10000);

  const load = () =>
    mockApi
      .get(id)
      .then((result) => {
        clock.sync(result.now);
        setInterview(result.interview);
      })
      .catch((reason) => setError(reason.status === 404 ? "This mock interview doesn't exist or isn't yours." : reason.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Scroll to the scorecard when opened from "Fill in the scorecard".
  useEffect(() => {
    if (interview && window.location.hash === "#scorecard") document.getElementById("scorecard")?.scrollIntoView();
  }, [interview]);

  const act = async (action, message) => {
    setBusy(true);
    setError("");
    try {
      const result = action === "accept" ? await mockApi.accept(id) : await mockApi[action](id, message);
      setInterview(result.interview);
      setSuccess(result.message);
      setMode("");
    } catch (reason) {
      setError(reason.message);
      load();
    } finally {
      setBusy(false);
    }
  };

  if (!interview) {
    return (
      <PageShell user={user}>
        <div className="pb-page mi-page mi-page--narrow">
          <a className="mi-back" href="/mock-interviews">
            ← Mock interviews
          </a>
          <Notice>{error}</Notice>
          {!error && <div className="mi-skeleton" aria-label="Loading" />}
        </div>
      </PageShell>
    );
  }

  const seeker = interview.myRole === "seeker";
  const now = clock.now();
  const open = roomOpen(interview, now);
  const before = ["invited", "accepted"].includes(interview.status) && now < new Date(interview.startsAt).getTime();
  const finished = ["completed", "missed"].includes(interview.status);
  const other = seeker ? interview.referrer : interview.seeker;

  return (
    <PageShell user={user}>
      <div className="pb-page mi-page mi-page--narrow">
        <a className="mi-back" href="/mock-interviews">
          ← Mock interviews
        </a>

        <header className="mi-detail-head">
          <div>
            <p className="mi-eyebrow">Mock interview</p>
            <h1>
              {interview.problem.title || (
                <>
                  A <DifficultyBadge value={interview.problem.difficulty} /> problem
                </>
              )}
            </h1>
            <div className="mi-detail-meta">
              <StatusChip status={interview.status} role={interview.myRole} />
              {interview.problem.title && <DifficultyBadge value={interview.problem.difficulty} />}
              <span>
                <Icon name="clock" className="pb-icon pb-icon--small" /> {formatSlot(interview.startsAt)} – {endTime(interview)} ({interview.durationMinutes} min)
              </span>
            </div>
          </div>
        </header>

        <Notice onClose={() => setError("")}>{error}</Notice>
        <Notice kind="success" onClose={() => setSuccess("")}>
          {success}
        </Notice>

        <div className="mi-people">
          <Person person={interview.referrer} label="Interviewer" />
          <Person person={interview.seeker} label="Job seeker" />
        </div>

        {/* What to do now */}
        {open && (
          <section className="mi-callout mi-callout--go">
            <div>
              <strong>The room is open.</strong>
              <p>The timer runs until {endTime(interview)}. {interview.callLink ? "Join the call too, so you can talk." : ""}</p>
            </div>
            <div className="mi-row-end">
              {interview.callLink && (
                <a className="pb-btn" href={interview.callLink} target="_blank" rel="noreferrer">
                  Join the call ↗
                </a>
              )}
              <a className="pb-btn pb-btn--primary pb-btn--large" href={`/mock-interviews/${interview._id}/room`}>
                Join the room
              </a>
            </div>
          </section>
        )}

        {seeker && interview.status === "invited" && !mode && (
          <section className="mi-callout">
            <div>
              <strong>{interview.referrer.fullName} invited you to a mock interview.</strong>
              <p>
                It’s a {interview.problem.difficulty} problem; you’ll see it when the room opens, 5 minutes before the start. Accept it
                before {formatSlot(interview.startsAt)} or the invitation expires.
              </p>
            </div>
            <div className="mi-row-end">
              <button type="button" className="pb-btn" disabled={busy} onClick={() => setMode("decline")}>
                Decline
              </button>
              <button type="button" className="pb-btn pb-btn--primary" disabled={busy} onClick={() => act("accept")}>
                {busy ? "Accepting…" : "Accept"}
              </button>
            </div>
          </section>
        )}
        {mode === "decline" && (
          <MessageBox
            label={`A message for ${interview.referrer.fullName.split(" ")[0]} (optional)`}
            placeholder="e.g. I have an exam that day. Could we do next week?"
            busy={busy}
            onCancel={() => setMode("")}
            onSend={(message) => act("decline", message)}
          />
        )}

        {before && !open && interview.status === "accepted" && (
          <section className="mi-callout">
            <div>
              <strong>The room opens {timeUntil(interview.opensAt, now)}</strong>
              <p>
                Come back 5 minutes before the start. {seeker ? "You’ll see the problem then." : `${interview.seeker.fullName} accepted.`}
              </p>
            </div>
          </section>
        )}
        {!seeker && interview.status === "invited" && (
          <section className="mi-callout">
            <div>
              <strong>Waiting for {interview.seeker.fullName} to accept.</strong>
              <p>If it isn’t accepted before the start time, it expires.</p>
            </div>
          </section>
        )}

        {before && !mode && (interview.status === "accepted" || !seeker) && (
          <p className="mi-cancel-line">
            Can’t make it?{" "}
            <button type="button" className="mi-link" onClick={() => setMode("cancel")}>
              Cancel this interview
            </button>
          </p>
        )}
        {mode === "cancel" && (
          <MessageBox
            label={`A message for ${other.fullName.split(" ")[0]} (optional)`}
            placeholder="e.g. Sorry, something came up at work. I'll send a new time."
            busy={busy}
            danger
            onCancel={() => setMode("")}
            onSend={(message) => act("cancel", message)}
          />
        )}

        {interview.status === "declined" && (
          <section className="mi-callout mi-callout--muted">
            <div>
              <strong>{seeker ? "You declined this invitation." : `${interview.seeker.fullName} declined.`}</strong>
              {interview.declineMessage && <p>“{interview.declineMessage}”</p>}
            </div>
          </section>
        )}
        {interview.status === "cancelled" && (
          <section className="mi-callout mi-callout--muted">
            <div>
              <strong>
                {interview.cancelledBy === interview.myRole ? "You cancelled this interview." : `${other.fullName} cancelled this interview.`}
              </strong>
              {interview.cancelMessage && <p>“{interview.cancelMessage}”</p>}
            </div>
          </section>
        )}
        {interview.status === "expired" && (
          <section className="mi-callout mi-callout--muted">
            <div>
              <strong>This invitation expired.</strong>
              <p>It wasn’t accepted before the start time.</p>
            </div>
          </section>
        )}
        {interview.status === "missed" && (
          <section className="mi-callout mi-callout--muted">
            <div>
              <strong>Missed.</strong>
              <p>
                {!interview.joined.referrer && !interview.joined.seeker
                  ? "Neither of you joined the room."
                  : `${interview.joined.referrer ? interview.seeker.fullName : interview.referrer.fullName} didn’t join the room.`}{" "}
                There’s no scorecard for a missed interview.
              </p>
            </div>
          </section>
        )}

        {/* After the interview */}
        {interview.status === "completed" && (
          <>
            {interview.scorecard && <ScorecardView interview={interview} />}
            {!interview.scorecard && interview.scorecardDue && (
              <ScorecardForm
                interview={interview}
                onSaved={(saved) => {
                  setInterview(saved);
                  setSuccess("Scorecard sent. They’ll get it by email too.");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
            {!interview.scorecard && seeker && !interview.scorecardClosed && (
              <section className="mi-callout mi-callout--muted">
                <div>
                  <strong>Waiting for the scorecard.</strong>
                  <p>{interview.referrer.fullName} has 7 days after the interview to send it. You’ll get an email.</p>
                </div>
              </section>
            )}
            {!interview.scorecard && interview.scorecardClosed && (
              <section className="mi-callout mi-callout--muted">
                <div>
                  <strong>Not scored.</strong>
                  <p>The scorecard wasn’t sent within 7 days.</p>
                </div>
              </section>
            )}
          </>
        )}

        {finished && interview.room && (
          <div className="mi-after">
            <section className="mi-panel">
              <header className="mi-panel-head">
                <h2>Final code</h2>
                <span className="mi-faint">
                  {LANGUAGE_LABEL[interview.room.language]} · {interview.room.runsUsed} run{interview.room.runsUsed === 1 ? "" : "s"}
                  {interview.endedEarly ? " · ended early" : ""}
                </span>
              </header>
              {interview.room.code.trim() ? <pre className="mi-code">{interview.room.code}</pre> : <p className="mi-empty">No code was written.</p>}
              {interview.problem.slug && (
                <a className="mi-link" href={`/problems/${interview.problem.slug}`}>
                  Open the problem in the Problem Bank →
                </a>
              )}
            </section>
            <section className="mi-panel">
              <header className="mi-panel-head">
                <h2>Chat</h2>
                <span className="mi-faint">{interview.chat.length} messages</span>
              </header>
              {interview.chat.length === 0 ? (
                <p className="mi-empty">No messages.</p>
              ) : (
                <ol className="mi-transcript">
                  {interview.chat.map((message, index) => (
                    <li key={index} className={message.from === interview.myRole ? "is-mine" : ""}>
                      <span className="mi-faint">
                        {message.from === "referrer" ? interview.referrer.fullName : interview.seeker.fullName} ·{" "}
                        {new Date(message.at).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}
                      </span>
                      <p>{message.text}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </div>
    </PageShell>
  );
}

