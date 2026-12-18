export default function InterviewProgress({ metrics }) {
  const recent = metrics?.recent || [];
  const points = recent.map((item, index) => {
    const x = recent.length === 1 ? 300 : 34 + (index * 532) / (recent.length - 1);
    const y = 150 - (Math.max(0, Math.min(10, item.averageScore || 0)) / 10) * 120;
    return { x, y };
  });
  const pointString = points.map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <section className="interview-card interview-performance" aria-label="Interview performance">
      <div className="interview-card-heading">
        <p className="interview-eyebrow">YOUR PROGRESS</p>
        <h2>Performance</h2>
      </div>
      <div className="interview-metric-grid">
        <div><strong>{metrics?.completedCount || 0}</strong><span>Completed</span></div>
        <div><strong>{Number(metrics?.averageScore || 0).toFixed(1)} / 10</strong><span>Average score</span></div>
        <div><strong>{metrics?.highestScore || 0} / 80</strong><span>Highest score</span></div>
      </div>
      {points.length ? (
        <div className="interview-chart-wrap">
          <svg
            className="interview-chart"
            viewBox="0 0 600 180"
            role="img"
            aria-label="Recent average interview scores out of ten"
          >
            {[30, 90, 150].map((y, index) => (
              <g key={y}>
                <line x1="30" x2="570" y1={y} y2={y} />
                <text x="4" y={y + 4}>{10 - index * 5}</text>
              </g>
            ))}
            {points.length > 1 && <polyline points={pointString} />}
            {points.map(({ x, y }, index) => (
              <circle key={`${x}-${index}`} cx={x} cy={y} r="4" />
            ))}
          </svg>
          <div className="interview-chart-caption">
            <span>Earlier</span><span>Average score per interview</span><span>Recent</span>
          </div>
        </div>
      ) : (
        <p className="interview-history-empty">Complete an interview to see your progress over time.</p>
      )}
    </section>
  );
}
