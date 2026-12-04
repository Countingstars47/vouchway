import { useState } from "react";
import { ApiError } from "../../api.js";
import { problemApi } from "./api.js";
import "./coding.css";

export function DifficultyBadge({ value }) {
  return <span className={`pb-difficulty pb-difficulty--${value.toLowerCase()}`}>{value}</span>;
}

export function TopicChips({ topics }) {
  return (
    <div className="pb-topics">
      {topics.map((topic) => (
        <span key={topic} className="pb-topic">
          {topic}
        </span>
      ))}
    </div>
  );
}

export function AuthorLine({ author, company }) {
  return (
    <span className="pb-author">
      <span className="pb-company">{company?.name || "Unknown company"}</span>
      {author && (
        <>
          <span aria-hidden="true">·</span>
          <span>{author.fullName}</span>
          {author.verified && (
            <span className="pb-verified" title={`Verified employee at ${company?.name || "this company"}`}>
              ✓ Verified
            </span>
          )}
        </>
      )}
    </span>
  );
}

function BookmarkIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="pb-bookmark-icon">
      <path
        d="M6.5 3.75h11a.75.75 0 01.75.75v15.6a.4.4 0 01-.63.33L12 16.6l-5.62 3.83a.4.4 0 01-.63-.33V4.5a.75.75 0 01.75-.75z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Save / Saved toggle for job seekers. Updates instantly and rolls back if the request fails.
export function BookmarkButton({ problem, onChange, compact = false }) {
  const [saved, setSaved] = useState(problem.bookmarked);
  const [count, setCount] = useState(problem.bookmarkCount);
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
    setCount((value) => Math.max(0, value + (next ? 1 : -1)));
    try {
      if (next) await problemApi.save(problem._id);
      else await problemApi.unsave(problem._id);
      onChange?.(next);
    } catch (requestError) {
      setSaved(!next);
      setCount((value) => Math.max(0, value + (next ? -1 : 1)));
      setError(requestError instanceof ApiError ? requestError.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={`pb-save${saved ? " pb-save--on" : ""}${compact ? " pb-save--compact" : ""}`}
      aria-pressed={saved}
      onClick={toggle}
      title={error || (saved ? "Remove from saved problems" : "Save this problem")}
    >
      <BookmarkIcon filled={saved} />
      {compact ? <span>{count}</span> : <span>{saved ? "Saved" : "Save problem"}</span>}
    </button>
  );
}

export function SavedCount({ count }) {
  return (
    <span className="pb-save pb-save--static" title="Saved by job seekers">
      <BookmarkIcon filled={false} />
      <span>{count}</span>
    </span>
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
