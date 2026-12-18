import { DifficultyBadge, Icon } from "../coding/ui.jsx";
import "../coding/coding.css";
import "./mock-interviews.css";

export { DifficultyBadge, Icon };

export const STATUS = {
  invited: { label: "Waiting for an answer", seekerLabel: "Invitation", tone: "wait" },
  accepted: { label: "Accepted", tone: "good" },
  declined: { label: "Declined", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "muted" },
  expired: { label: "Expired", tone: "muted" },
  completed: { label: "Completed", tone: "brand" },
  missed: { label: "Missed", tone: "muted" },
};

export const MARKS = { 1: "Poor", 2: "Fair", 3: "Good", 4: "Very good", 5: "Excellent" };
export const MARK_FIELDS = [
  ["problemSolving", "Problem solving", "Understood the problem, found a working approach, handled edge cases."],
  ["codeQuality", "Code quality", "Readable, sensible names, no needless complexity."],
  ["communication", "Communication", "Explained their thinking, asked good questions, took hints well."],
];

export function StatusChip({ status, role }) {
  const info = STATUS[status] || STATUS.invited;
  const label = role === "seeker" && info.seekerLabel ? info.seekerLabel : info.label;
  return <span className={`mi-chip mi-chip--${info.tone}`}>{label}</span>;
}

// "Sat, 20 Dec · 7:30 pm" (the browser's clock; VouchWay users are in Bangladesh).
export function formatSlot(value) {
  const date = new Date(value);
  const day = date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const time = date.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${day} · ${time}`;
}

export function formatDay(value) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// "in 2 days", "in 3 h 10 min", "in 4 min", "now".
export function timeUntil(value, now = Date.now()) {
  const ms = new Date(value).getTime() - now;
  if (ms <= 0) return "now";
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `in ${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  if (hours < 48) return `in ${hours} h`;
  return `in ${Math.floor(hours / 24)} days`;
}

export function Person({ person, label }) {
  if (!person) return null;
  const initials = person.fullName
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span className="mi-person">
      <span className="mi-avatar" aria-hidden="true">
        {initials}
      </span>
      <span>
        {label && <span className="mi-person-label">{label}</span>}
        <strong>{person.fullName}</strong>
        <span className="mi-person-sub">
          {person.jobTitle ? `${person.jobTitle}${person.company ? ` · ${person.company}` : ""}` : person.headline || `@${person.username}`}
        </span>
      </span>
    </span>
  );
}

export function Notice({ kind = "error", children, onClose }) {
  if (!children) return null;
  return (
    <div className={`form-notice${kind === "success" ? " form-notice--success" : ""} mi-notice`} role={kind === "success" ? "status" : "alert"}>
      <span>{children}</span>
      {onClose && (
        <button type="button" className="mi-notice-close" aria-label="Dismiss" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}

export function Marks({ scorecard }) {
  return (
    <ul className="mi-marks">
      {MARK_FIELDS.map(([field, label]) => (
        <li key={field}>
          <span>{label}</span>
          <span className="mi-dots" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((value) => (
              <span key={value} className={value <= scorecard[field] ? "is-on" : ""} />
            ))}
          </span>
          <strong>
            {scorecard[field]} · {MARKS[scorecard[field]]}
          </strong>
        </li>
      ))}
    </ul>
  );
}
