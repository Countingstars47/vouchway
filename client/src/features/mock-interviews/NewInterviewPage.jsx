import { useEffect, useMemo, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { mockApi } from "./api.js";
import { DifficultyBadge, formatSlot, Icon, Notice, Person } from "./ui.jsx";

const DURATIONS = [30, 45, 60];

function localDate(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Tomorrow at 8 pm: a sensible default for someone with a day job.
function defaultSlot() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return { date: localDate(date), time: "20:00" };
}

function useDebounced(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function SeekerPicker({ seeker, onChoose, locked }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const search = useDebounced(q.trim());

  useEffect(() => {
    if (search.length < 2) {
      setResults(null);
      return undefined;
    }
    let active = true;
    mockApi
      .searchSeekers(search)
      .then((result) => active && setResults(result.seekers))
      .catch((reason) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [search]);

  if (seeker) {
    return (
      <div className="mi-picked">
        <Person person={seeker} />
        {!locked && (
          <button type="button" className="mi-link" onClick={() => onChoose(null)}>
            Change
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mi-picker">
      <label className="mi-search">
        <Icon name="search" className="pb-icon pb-icon--small" />
        <span className="pb-sr-only">Search job seekers</span>
        <input value={q} placeholder="Search by name or username" maxLength={60} onChange={(event) => setQ(event.target.value)} />
      </label>
      <Notice>{error}</Notice>
      {results && results.length === 0 && <p className="mi-faint">No job seekers match “{search}”.</p>}
      {results && results.length > 0 && (
        <ul className="mi-options">
          {results.map((person) => (
            <li key={person._id}>
              <button type="button" className="mi-option" onClick={() => onChoose(person)}>
                <Person person={person} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProblemPicker({ seeker, problem, onChoose }) {
  const [q, setQ] = useState("");
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState("");
  const search = useDebounced(q.trim());
  const seekerId = seeker?._id;

  useEffect(() => {
    let active = true;
    mockApi
      .problems(search, seekerId)
      .then((result) => active && setProblems(result.problems))
      .catch((reason) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [search, seekerId]);

  return (
    <div className="mi-picker">
      <label className="mi-search">
        <Icon name="search" className="pb-icon pb-icon--small" />
        <span className="pb-sr-only">Search problems</span>
        <input value={q} placeholder="Search the Problem Bank by title" maxLength={100} onChange={(event) => setQ(event.target.value)} />
      </label>
      <Notice>{error}</Notice>
      {problems && problems.length === 0 && <p className="mi-faint">No problems match.</p>}
      {problems && problems.length > 0 && (
        <ul className="mi-options mi-options--problems" role="radiogroup" aria-label="Problem">
          {problems.map((item) => (
            <li key={item._id}>
              <button
                type="button"
                role="radio"
                aria-checked={problem?._id === item._id}
                className={`mi-option mi-problem ${problem?._id === item._id ? "is-on" : ""}`}
                onClick={() => onChoose(item)}
              >
                <span className="mi-problem-title">{item.title}</span>
                <span className="mi-problem-meta">
                  <DifficultyBadge value={item.difficulty} />
                  {item.company && <span>{item.company}</span>}
                  {item.mine && <span className="mi-tag">Yours</span>}
                  {item.solvedBySeeker && <span className="mi-tag mi-tag--warn">{seeker?.fullName.split(" ")[0]} solved it already</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// /mock-interviews/new  (?seeker=<id>&request=<referral request id> when invited from a referral request)
export default function NewInterviewPage({ user }) {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const fromRequest = params.get("request") || "";
  const [seeker, setSeeker] = useState(null);
  const [problem, setProblem] = useState(null);
  const [{ date, time }, setSlot] = useState(defaultSlot);
  const [duration, setDuration] = useState(45);
  const [callLink, setCallLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = params.get("seeker");
    if (!id) return;
    mockApi
      .seeker(id)
      .then((result) => setSeeker(result.seeker))
      .catch((reason) => setError(reason.message));
  }, [params]);

  if (user.role !== "referrer" || user.verificationStatus !== "approved") {
    return (
      <PageShell user={user}>
        <div className="pb-page mi-page">
          <Notice>Only verified referrers can set up mock interviews.</Notice>
        </div>
      </PageShell>
    );
  }

  const startsAt = date && time ? new Date(`${date}T${time}`) : null;
  const tooSoon = startsAt && startsAt.getTime() < Date.now() + 5 * 60 * 1000;
  const missing = [!seeker && "a job seeker", !problem && "a problem", !startsAt && "a date and time"].filter(Boolean);

  const submit = async (event) => {
    event.preventDefault();
    if (missing.length || tooSoon) return;
    setBusy(true);
    setError("");
    try {
      const result = await mockApi.create({
        seeker: seeker._id,
        problem: problem._id,
        startsAt: startsAt.toISOString(),
        durationMinutes: duration,
        callLink: callLink.trim(),
        ...(fromRequest ? { referralRequest: fromRequest } : {}),
      });
      window.location.assign(`/mock-interviews/${result.interview._id}?sent=1`);
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  };

  return (
    <PageShell user={user}>
      <div className="pb-page mi-page mi-page--narrow">
        <a className="mi-back" href="/mock-interviews">
          ← Mock interviews
        </a>
        <div className="mi-hero">
          <div>
            <p className="mi-eyebrow">New mock interview</p>
            <h1>Set up a mock interview</h1>
            <p className="mi-lede">
              The job seeker gets an invitation by email and on their Mock Interviews page. They only see the problem’s
              difficulty until the room opens.
            </p>
          </div>
        </div>

        <form className="mi-form" onSubmit={submit}>
          <fieldset className="mi-step">
            <legend>
              <span className="mi-step-number">1</span> Who
            </legend>
            {fromRequest && seeker && <p className="mi-faint">From {seeker.fullName}’s referral request.</p>}
            <SeekerPicker seeker={seeker} onChoose={setSeeker} locked={Boolean(fromRequest)} />
          </fieldset>

          <fieldset className="mi-step">
            <legend>
              <span className="mi-step-number">2</span> Problem
            </legend>
            <p className="mi-faint">Pick one they haven’t solved, so it’s a real test.</p>
            <ProblemPicker seeker={seeker} problem={problem} onChoose={setProblem} />
          </fieldset>

          <fieldset className="mi-step">
            <legend>
              <span className="mi-step-number">3</span> When
            </legend>
            <div className="mi-when">
              <label>
                <span>Date</span>
                <input className="mi-input" type="date" min={localDate(new Date())} value={date} onChange={(event) => setSlot({ date: event.target.value, time })} required />
              </label>
              <label>
                <span>Start time</span>
                <input className="mi-input" type="time" value={time} onChange={(event) => setSlot({ date, time: event.target.value })} required />
              </label>
              <div className="mi-durations" role="radiogroup" aria-label="Length">
                <span>Length</span>
                <div>
                  {DURATIONS.map((minutes) => (
                    <button key={minutes} type="button" role="radio" aria-checked={duration === minutes} className={`mi-pill ${duration === minutes ? "is-on" : ""}`} onClick={() => setDuration(minutes)}>
                      {minutes} min
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {startsAt && !tooSoon && (
              <p className="mi-faint">
                {formatSlot(startsAt)} to {new Date(startsAt.getTime() + duration * 60000).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}
              </p>
            )}
            {tooSoon && <p className="mi-warn">Choose a time at least 5 minutes from now, so they can accept it.</p>}
          </fieldset>

          <fieldset className="mi-step">
            <legend>
              <span className="mi-step-number">4</span> Call link <span className="mi-optional">optional</span>
            </legend>
            <p className="mi-faint">The room has a shared editor and a chat, but no voice. Paste a Google Meet or Zoom link so you can talk.</p>
            <input className="mi-input" type="url" value={callLink} maxLength={300} placeholder="https://meet.google.com/abc-defg-hij" onChange={(event) => setCallLink(event.target.value)} />
          </fieldset>

          <Notice onClose={() => setError("")}>{error}</Notice>
          <div className="mi-form-foot">
            {missing.length > 0 && <span className="mi-faint">Choose {missing.join(", ")}.</span>}
            <button type="submit" className="pb-btn pb-btn--primary pb-btn--large" disabled={busy || missing.length > 0 || tooSoon}>
              {busy ? "Sending…" : "Send invitation"}
            </button>
          </div>
        </form>
      </div>
    </PageShell>
  );
}
