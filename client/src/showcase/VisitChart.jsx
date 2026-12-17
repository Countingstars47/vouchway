import { useState } from "react";

const SERIES = [
  { key: "loggedIn", label: "Logged in", color: "#059669" },
  { key: "anonymous", label: "Not logged in", color: "#7c5cd6" },
];
const HEIGHT = 180;

const day = (value) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });

// Round the top of the axis up so the gridlines are whole numbers.
function axisTop(max) {
  const step = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000].find((size) => size * 4 >= max) || Math.ceil(max / 4);
  return step * 4;
}

// Stacked columns: one per week, split by logged in / not logged in.
function VisitChart({ weeks }) {
  const [active, setActive] = useState(null);
  const top = axisTop(Math.max(...weeks.map((week) => week.loggedIn + week.anonymous)));

  return (
    <div>
      <ul className="flex gap-4 text-xs text-slate-600">
        {SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: series.color }} />
            {series.label}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex gap-2">
        <div className="relative w-8 text-right text-xs text-slate-400" style={{ height: HEIGHT }} aria-hidden="true">
          {[4, 2, 0].map((part) => (
            <span key={part} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - part * 25}%` }}>
              {(top * part) / 4}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex" style={{ height: HEIGHT }}>
            {[0, 50, 100].map((line) => (
              <span key={line} className="absolute inset-x-0 h-px bg-slate-200" style={{ top: `${line}%` }} aria-hidden="true" />
            ))}
            {weeks.map((week, index) => {
              const label = `${day(week.start)} – ${day(week.end)}: ${week.loggedIn} logged in, ${week.anonymous} not logged in`;
              const bars = SERIES.filter((series) => week[series.key] > 0);
              return (
                <div
                  key={week.start}
                  tabIndex={0}
                  aria-label={label}
                  className="relative flex flex-1 flex-col-reverse items-center gap-0.5 outline-none hover:bg-slate-500/5 focus-visible:bg-slate-500/10"
                  onMouseEnter={() => setActive(index)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                >
                  {bars.map((series, position) => (
                    <span
                      key={series.key}
                      className={`relative w-6 max-w-[70%] ${position === bars.length - 1 ? "rounded-t" : ""}`}
                      style={{ height: (week[series.key] / top) * HEIGHT, background: series.color }}
                    />
                  ))}
                  {active === index && (
                    <div
                      className={`pointer-events-none absolute top-0 z-10 w-40 rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg ${index < 2 ? "left-0" : index > weeks.length - 3 ? "right-0" : ""}`}
                    >
                      <p className="font-semibold">{day(week.start)} – {day(week.end)}</p>
                      {SERIES.map((series) => (
                        <p key={series.key} className="mt-1 flex justify-between text-slate-600">
                          <span>{series.label}</span>
                          <strong className="text-slate-900">{week[series.key]}</strong>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex text-center text-[11px] text-slate-500" aria-hidden="true">
            {weeks.map((week) => (
              <span key={week.start} className="flex-1 pt-1">{day(week.start)}</span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-slate-600">Show as a table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs uppercase text-slate-500">
            <tr><th className="py-1">Week</th><th>Logged in</th><th>Not logged in</th></tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.start} className="border-t border-slate-100">
                <td className="py-1">{day(week.start)} – {day(week.end)}</td>
                <td>{week.loggedIn}</td>
                <td>{week.anonymous}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export default VisitChart;
