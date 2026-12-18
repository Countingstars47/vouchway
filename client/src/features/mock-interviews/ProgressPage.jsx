import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { mockApi } from "./api.js";
import { formatDay, MARK_FIELDS, Notice } from "./ui.jsx";

const LEVELS = [
  ["Easy", "easy"],
  ["Medium", "medium"],
  ["Hard", "hard"],
];

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

// Mock interview scores over time: one point per scorecard (the average of the three marks, 1–5).
function ScoreChart({ points }) {
  const width = 640;
  const height = 220;
  const pad = { left: 34, right: 16, top: 14, bottom: 30 };
  const x = (index) => (points.length === 1 ? (pad.left + width - pad.right) / 2 : pad.left + (index * (width - pad.left - pad.right)) / (points.length - 1));
  const y = (value) => pad.top + ((5 - value) * (height - pad.top - pad.bottom)) / 4;
  const line = points.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(point.average).toFixed(1)}`).join(" ");
  return (
    <svg className="mi-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Mock interview scores: ${points.map((point) => point.average).join(", ")} out of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <g key={value}>
          <line x1={pad.left} x2={width - pad.right} y1={y(value)} y2={y(value)} className="mi-chart-grid" />
          <text x={pad.left - 10} y={y(value) + 4} textAnchor="end" className="mi-chart-label">
            {value}
          </text>
        </g>
      ))}
      <path d={line} className="mi-chart-line" />
      {points.map((point, index) => (
        <g key={point._id}>
          <circle cx={x(index)} cy={y(point.average)} r="5" className="mi-chart-dot">
            <title>
              {formatDay(point.date)}: {point.average} / 5 with {point.referrer}
            </title>
          </circle>
          <text x={x(index)} y={height - 8} textAnchor="middle" className="mi-chart-label">
            {new Date(point.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Leaderboard({ board }) {
  const [week, setWeek] = useState("thisWeek");
  if (!board) return <div className="mi-skeleton" aria-label="Loading" />;
  const current = board[week];
  const range = `${formatDay(current.from)} – ${formatDay(new Date(new Date(current.to).getTime() - 1))}`;
  return (
    <section className="pb-panel mi-board" aria-label="Weekly leaderboard">
      <header className="mi-panel-head">
        <div>
          <h2>Weekly leaderboard</h2>
          <span className="mi-faint">New problems solved. Starts fresh every Saturday.</span>
        </div>
        <div className="mi-switch" role="tablist" aria-label="Week">
          {[
            ["thisWeek", "This week"],
            ["lastWeek", "Last week"],
          ].map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={week === key} className={`mi-pill ${week === key ? "is-on" : ""}`} onClick={() => setWeek(key)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      <p className="mi-faint mi-board-range">{range}</p>
      {current.top.length === 0 ? (
        <p className="mi-empty">{week === "thisWeek" ? "Nobody has solved a new problem yet this week. Be the first." : "Nobody solved a new problem last week."}</p>
      ) : (
        <ol className="mi-board-list">
          {current.top.map((entry) => (
            <li key={entry._id} className={entry.isMe ? "is-me" : ""}>
              <span className={`mi-rank mi-rank--${entry.rank}`}>{entry.rank}</span>
              <span className="mi-board-name">
                <a href={`/u/${entry.username}`}>{entry.fullName}</a>
                {entry.isMe && <span className="mi-tag">You</span>}
                {entry.headline && <span className="mi-faint">{entry.headline}</span>}
              </span>
              <strong>{plural(entry.solved, "problem")}</strong>
            </li>
          ))}
        </ol>
      )}
      {current.me && current.me.rank > 10 && (
        <p className="mi-faint">
          You’re #{current.me.rank} with {plural(current.me.solved, "new problem")}.
        </p>
      )}
    </section>
  );
}

// /progress   job seekers: their progress + the leaderboard; others: the leaderboard
export default function ProgressPage({ user }) {
  const seeker = user.role === "job_seeker";
  const [progress, setProgress] = useState(null);
  const [board, setBoard] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (seeker) mockApi.progress().then(setProgress).catch((reason) => setError(reason.message));
    mockApi.leaderboard().then(setBoard).catch((reason) => setError(reason.message));
  }, [seeker]);

  const p = progress;
  return (
    <PageShell user={user}>
      <div className="pb-page mi-page">
        <div className="mi-hero">
          <div>
            <p className="mi-eyebrow">{seeker ? "Coding progress" : "Leaderboard"}</p>
            <h1>{seeker ? "How you’re doing" : "Who’s practising most"}</h1>
            <p className="mi-lede">
              {seeker
                ? "Built from your Problem Bank submissions and your mock interview scorecards."
                : "Job seekers who solved the most new Problem Bank problems this week."}
            </p>
          </div>
          <div className="mi-hero-actions">
            <a className="pb-btn pb-btn--large" href="/problems">
              Problem Bank
            </a>
            <a className="pb-btn pb-btn--large" href="/mock-interviews">
              Mock interviews
            </a>
          </div>
        </div>
        <Notice onClose={() => setError("")}>{error}</Notice>

        {seeker && !p && !error && <div className="mi-skeleton" aria-label="Loading" />}
        {p && (
          <>
            <div className="mi-stats">
              <section className="pb-panel mi-stat">
                <span className="mi-label">Problems solved</span>
                <strong className="mi-stat-number">{p.solved.total}</strong>
                <ul className="mi-levels">
                  {LEVELS.map(([level, key]) => {
                    const entry = p.solved.byDifficulty[level];
                    return (
                      <li key={level}>
                        <span className={`pb-difficulty-text pb-difficulty-text--${key}`}>{level}</span>
                        <span className="mi-bar" aria-hidden="true">
                          <span className={`mi-bar-fill mi-bar-fill--${key}`} style={{ width: `${entry.total ? (entry.solved / entry.total) * 100 : 0}%` }} />
                        </span>
                        <span className="mi-level-count">
                          {entry.solved} of {entry.total}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section className="pb-panel mi-stat">
                <span className="mi-label">Acceptance rate</span>
                <strong className="mi-stat-number">{p.submissions.acceptanceRate === null ? "–" : `${Math.round(p.submissions.acceptanceRate)}%`}</strong>
                <span className="mi-faint">
                  {p.submissions.total
                    ? `${p.submissions.accepted} accepted of ${plural(p.submissions.total, "submission")}`
                    : "No submissions yet"}
                </span>
              </section>
              <section className="pb-panel mi-stat">
                <span className="mi-label">Daily streak</span>
                <strong className="mi-stat-number">{plural(p.streak.current, "day")}</strong>
                <span className="mi-faint">
                  {p.streak.current > 0 && !p.streak.solvedToday
                    ? "Solve a problem today to keep it going."
                    : p.streak.solvedToday
                      ? "You solved something today."
                      : "Solve a problem to start a streak."}
                </span>
                <span className="mi-faint">Longest: {plural(p.streak.longest, "day")}</span>
              </section>
            </div>

            <section className="pb-panel mi-scores" aria-label="Mock interview scores">
              <header className="mi-panel-head">
                <div>
                  <h2>Mock interview scores</h2>
                  <span className="mi-faint">The average of the three marks on each scorecard, out of 5.</span>
                </div>
              </header>
              {p.mockInterviews.length === 0 ? (
                <p className="mi-empty">No scorecards yet. After a mock interview, the interviewer’s scorecard shows up here.</p>
              ) : (
                <>
                  <ScoreChart points={p.mockInterviews} />
                  <ul className="mi-score-list">
                    {[...p.mockInterviews].reverse().map((item) => (
                      <li key={item._id}>
                        <a href={`/mock-interviews/${item._id}`}>
                          <strong>{item.average} / 5</strong>
                          <span>
                            {formatDay(item.date)} · {item.problem} with {item.referrer}
                          </span>
                          <span className="mi-faint">
                            {MARK_FIELDS.map(([field, label]) => `${label} ${item[field]}`).join(" · ")}
                            {item.wouldRefer ? " · Would refer: yes" : ""}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </>
        )}

        <Leaderboard board={board} />
      </div>
    </PageShell>
  );
}
