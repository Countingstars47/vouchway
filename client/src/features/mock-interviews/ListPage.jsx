import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { mockApi } from "./api.js";
import { DifficultyBadge, formatSlot, Icon, Notice, Person, StatusChip, timeUntil } from "./ui.jsx";
import { roomOpen, useClock } from "./useClock.js";

function InterviewCard({ interview, clock, onAccept, busy }) {
  const seeker = interview.myRole === "seeker";
  const other = seeker ? interview.referrer : interview.seeker;
  const open = roomOpen(interview, clock.now());
  const upcoming = ["invited", "accepted"].includes(interview.status) && !open;
  return (
    <li className="mi-card">
      <a className="mi-card-link" href={`/mock-interviews/${interview._id}`} aria-label={`Open the mock interview with ${other?.fullName}`} />
      <div className="mi-card-main">
        <Person person={other} label={seeker ? "Interviewer" : "Job seeker"} />
        <div className="mi-card-facts">
          <span>
            <Icon name="clock" className="pb-icon pb-icon--small" /> {formatSlot(interview.startsAt)} · {interview.durationMinutes} min
          </span>
          <span>
            <DifficultyBadge value={interview.problem.difficulty} />
            {interview.problem.title ? ` ${interview.problem.title}` : " problem (shown when the room opens)"}
          </span>
        </div>
      </div>
      <div className="mi-card-side">
        <StatusChip status={interview.status} role={interview.myRole} />
        {upcoming && <span className="mi-faint">starts {timeUntil(interview.startsAt, clock.now())}</span>}
        {interview.scorecardDue && <span className="mi-due">Scorecard due by {formatSlot(interview.scorecardDue)}</span>}
        {interview.scorecard && <span className="mi-faint">Score {interview.scorecard.average} / 5</span>}
        <div className="mi-card-actions">
          {open && (
            <a className="pb-btn pb-btn--primary" href={`/mock-interviews/${interview._id}/room`}>
              Join the room
            </a>
          )}
          {seeker && interview.status === "invited" && (
            <button type="button" className="pb-btn pb-btn--primary" disabled={busy === interview._id} onClick={() => onAccept(interview)}>
              {busy === interview._id ? "Accepting…" : "Accept"}
            </button>
          )}
          {interview.scorecardDue && (
            <a className="pb-btn pb-btn--primary" href={`/mock-interviews/${interview._id}#scorecard`}>
              Fill in the scorecard
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

function Section({ title, note, items, clock, onAccept, busy, empty }) {
  return (
    <section className="mi-section">
      <header className="mi-section-head">
        <h2>
          {title} <span className="mi-count">{items.length}</span>
        </h2>
        {note && <p>{note}</p>}
      </header>
      {items.length === 0 ? (
        <p className="mi-empty">{empty}</p>
      ) : (
        <ul className="mi-cards">
          {items.map((interview) => (
            <InterviewCard key={interview._id} interview={interview} clock={clock} onAccept={onAccept} busy={busy} />
          ))}
        </ul>
      )}
    </section>
  );
}

// /mock-interviews
export default function ListPage({ user }) {
  const [interviews, setInterviews] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState("");
  const clock = useClock();
  const seeker = user.role === "job_seeker";

  const load = () =>
    mockApi
      .list()
      .then((result) => {
        clock.sync(result.now);
        setInterviews(result.interviews);
      })
      .catch((reason) => setError(reason.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accept = async (interview) => {
    setBusy(interview._id);
    setError("");
    try {
      const result = await mockApi.accept(interview._id);
      setSuccess(result.message);
      setInterviews((list) => list.map((item) => (item._id === interview._id ? result.interview : item)));
    } catch (reason) {
      setError(reason.message);
      load();
    } finally {
      setBusy("");
    }
  };

  const list = interviews || [];
  const byTime = (a, b) => new Date(a.startsAt) - new Date(b.startsAt);
  const active = (item) => ["invited", "accepted"].includes(item.status);
  const invitations = list.filter((item) => seeker && item.status === "invited").sort(byTime);
  const upcoming = list.filter((item) => active(item) && !(seeker && item.status === "invited")).sort(byTime);
  const toScore = list.filter((item) => item.scorecardDue);
  const past = list.filter((item) => !active(item) && !item.scorecardDue);

  return (
    <PageShell user={user}>
      <div className="pb-page mi-page">
        <div className="mi-hero">
          <div>
            <p className="mi-eyebrow">Mock interviews</p>
            <h1>{seeker ? "Practise with a real engineer" : "Interview job seekers before you refer them"}</h1>
            <p className="mi-lede">
              {seeker
                ? "Verified employees invite you to a live coding interview: a shared code editor, a chat, a timer and usually a call. You see the problem when the room opens, and get a scorecard afterwards."
                : "Pick a problem from the Problem Bank and a time, and invite a job seeker. You code together in a shared editor, then fill in a short scorecard so they know what to work on."}
            </p>
          </div>
          <div className="mi-hero-actions">
            {seeker ? (
              <a className="pb-btn pb-btn--large" href="/progress">
                Your coding progress
              </a>
            ) : (
              <a className="pb-btn pb-btn--primary pb-btn--large" href="/mock-interviews/new">
                <Icon name="plus" className="pb-icon pb-icon--small" /> New mock interview
              </a>
            )}
          </div>
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>
        <Notice kind="success" onClose={() => setSuccess("")}>
          {success}
        </Notice>
        {!interviews && !error && <div className="mi-skeleton" aria-label="Loading" />}

        {interviews && (
          <>
            {seeker && (
              <Section
                title="Invitations"
                note="Accept before the start time, or the invitation expires."
                items={invitations}
                clock={clock}
                onAccept={accept}
                busy={busy}
                empty="No invitations right now. Referrers usually invite people who sent them a referral request."
              />
            )}
            {!seeker && toScore.length > 0 && (
              <Section
                title="Scorecards to fill in"
                note="Within 7 days after the interview. The note on what to improve helps the most."
                items={toScore}
                clock={clock}
                empty=""
              />
            )}
            <Section
              title="Coming up"
              note="The room opens 5 minutes before the start."
              items={upcoming}
              clock={clock}
              onAccept={accept}
              busy={busy}
              empty={seeker ? "Nothing scheduled." : "Nothing scheduled. Invite someone from an accepted referral request, or with New mock interview."}
            />
            <Section title="Past" items={past} clock={clock} empty="No past interviews yet." />
          </>
        )}
      </div>
    </PageShell>
  );
}
