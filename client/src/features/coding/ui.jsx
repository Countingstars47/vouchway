import { useState } from "react";
import { ApiError } from "../../api.js";
import { problemApi } from "./api.js";
import "./coding.css";

export function DifficultyBadge({ value }) {
  return <span className={`pb-difficulty pb-difficulty--${value.toLowerCase()}`}>{value}</span>;
}

export function DifficultyText({ value }) {
  return <span className={`pb-difficulty-text pb-difficulty-text--${value.toLowerCase()}`}>{value}</span>;
}

export function TopicChips({ topics, small = false }) {
  if (!topics?.length) return null;
  return (
    <div className={`pb-topics${small ? " pb-topics--small" : ""}`}>
      {topics.map((topic) => (
        <span key={topic} className="pb-topic">
          {topic}
        </span>
      ))}
    </div>
  );
}

export function VerifiedMark({ company }) {
  return (
    <span className="pb-verified" title={`Verified employee at ${company || "this company"}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1.5l1.7 1.2 2.1-.1.7 2 1.7 1.2-.6 2 .6 2-1.7 1.2-.7 2-2.1-.1L8 14.5l-1.7-1.2-2.1.1-.7-2-1.7-1.2.6-2-.6-2 1.7-1.2.7-2 2.1.1z" fill="currentColor" />
        <path d="M5.6 8.1l1.6 1.6 3.3-3.4" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Verified
    </span>
  );
}

export function Icon({ name, className = "pb-icon" }) {
  const paths = {
    search: <path d="M11 18a7 7 0 110-14 7 7 0 010 14zm9 2l-4.35-4.35" />,
    clock: <path d="M12 21a9 9 0 110-18 9 9 0 010 18zm0-13v4.5l3 1.8" />,
    lock: <path d="M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 017 0v2.5" />,
    building: <path d="M4.5 20.5v-15l8-2.5v17.5M12.5 8.5h7v12M7.5 8h2M7.5 11.5h2M7.5 15h2M15.5 12h1.5M15.5 15.5h1.5M3 20.5h18" />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    circle: <path d="M12 20a8 8 0 110-16 8 8 0 010 16z" />,
    close: <path d="M7 7l10 10M17 7L7 17" />,
    plus: <path d="M12 5v14M5 12h14" />,
    filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function BookmarkIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="pb-icon">
      <path
        d="M6.5 3.75h11a.75.75 0 01.75.75v15.6a.4.4 0 01-.63.33L12 16.6l-5.62 3.83a.4.4 0 01-.63-.33V4.5a.75.75 0 01.75-.75z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Save toggle for job seekers. Updates instantly and rolls back if the request fails.
// variant: "icon" (list rows) or "full" (problem page).
export function BookmarkButton({ problem, onChange, variant = "full" }) {
  const [saved, setSaved] = useState(problem.bookmarked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(event) {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    const next = !saved;
    setBusy(true);
    setError("");
    setSaved(next);
    try {
      if (next) await problemApi.save(problem._id);
      else await problemApi.unsave(problem._id);
      onChange?.(next);
    } catch (requestError) {
      setSaved(!next);
      setError(requestError instanceof ApiError ? requestError.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  const label = saved ? "Remove from saved" : "Save for later";
  if (variant === "icon") {
    return (
      <button
        type="button"
        className={`pb-save-icon${saved ? " pb-save-icon--on" : ""}`}
        aria-pressed={saved}
        aria-label={`${label}: ${problem.title}`}
        title={error || label}
        onClick={toggle}
      >
        <BookmarkIcon filled={saved} />
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`pb-save${saved ? " pb-save--on" : ""}`}
      aria-pressed={saved}
      title={error || undefined}
      onClick={toggle}
    >
      <BookmarkIcon filled={saved} />
      {saved ? "Saved" : "Save for later"}
    </button>
  );
}

export function Notice({ kind = "error", children }) {
  if (!children) return null;
  return (
    <div
      className={`form-notice${kind === "success" ? " form-notice--success" : ""}`}
      role={kind === "success" ? "status" : "alert"}
    >
      {children}
    </div>
  );
}

export function errorText(error, fallback = "Something went wrong. Check your connection.") {
  return error instanceof ApiError ? error.message : fallback;
}
