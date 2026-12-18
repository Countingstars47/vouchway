function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

export default function InterviewHistory({ sessions, onOpen, selectedId }) {
  return (
    <section className="interview-card interview-history" aria-label="Interview history">
      <div className="interview-card-heading">
        <p className="interview-eyebrow">PAST PRACTICE</p>
        <h2>Interview history</h2>
      </div>
      {sessions.length ? (
        <ul>
          {sessions.map((session) => (
            <li key={session._id}>
              <button
                type="button"
                onClick={() => onOpen(session._id)}
                aria-current={selectedId === session._id ? "page" : undefined}
              >
                <span className="interview-history-copy">
                  <strong>{session.jobTitle || "Interview practice"}</strong>
                  <span>{session.resumeTitle}</span>
                  <small>{formatDate(session.createdAt)}</small>
                </span>
                <span className="interview-history-score">{session.totalScore} / 80</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="interview-history-empty">Completed interviews will appear here.</p>
      )}
    </section>
  );
}
