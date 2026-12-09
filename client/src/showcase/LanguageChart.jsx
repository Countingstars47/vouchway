// "Top Languages" bars, built from the projects imported from GitHub.
function LanguageChart({ languages }) {
  if (!languages || languages.length === 0) return null;
  const max = Math.max(...languages.map((item) => item.count));

  return (
    <section className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Top languages</h2>
      <ul className="mt-4 space-y-3">
        {languages.map((item) => (
          <li key={item.language} className="text-sm">
            <div className="flex justify-between font-medium text-slate-700">
              <span>{item.language}</span>
              <span className="text-slate-500">
                {item.count} {item.count === 1 ? "project" : "projects"} · {item.percent}%
              </span>
            </div>
            <div
              className="mt-1 h-2.5 rounded-full bg-slate-100"
              role="img"
              aria-label={`${item.language}: ${item.percent}%`}
            >
              <div
                className="h-2.5 rounded-full bg-emerald-600"
                style={{ width: `${Math.max(6, (item.count / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default LanguageChart;
