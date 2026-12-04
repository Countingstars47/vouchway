import { useCallback, useEffect, useMemo, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { companiesApi, problemApi } from "./api.js";
import {
  AuthorLine,
  BookmarkButton,
  DifficultyBadge,
  Notice,
  SavedCount,
  TopicChips,
  errorText,
} from "./ui.jsx";

const PAGE_SIZE = 10;
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const SORT_LABELS = {
  newest: "Newest first",
  saved: "Most saved",
  easiest: "Easiest first",
  hardest: "Hardest first",
  oldest: "Oldest first",
};

// Filters live in the address bar, so a filtered list can be refreshed, shared or returned to.
function readFilters() {
  const params = new URLSearchParams(window.location.search);
  return {
    search: params.get("search") || "",
    difficulty: (params.get("difficulty") || "").split(",").filter((value) => DIFFICULTIES.includes(value)),
    topic: params.get("topic") || "",
    company: params.get("company") || "",
    sort: SORT_LABELS[params.get("sort")] ? params.get("sort") : "newest",
    view: ["saved", "mine"].includes(params.get("view")) ? params.get("view") : "all",
    page: Math.max(1, Number.parseInt(params.get("page"), 10) || 1),
  };
}

function writeFilters(filters) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.difficulty.length) params.set("difficulty", filters.difficulty.join(","));
  if (filters.topic) params.set("topic", filters.topic);
  if (filters.company) params.set("company", filters.company);
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.view !== "all") params.set("view", filters.view);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  window.history.replaceState(null, "", `/problems${query ? `?${query}` : ""}`);
}

function ProblemRow({ problem, user, onSavedChange }) {
  return (
    <li className="pb-row">
      <div className="pb-row-main">
        <div className="pb-row-title">
          <h3>
            {/* The link covers the whole row (see .pb-row-link::after in coding.css). */}
            <a className="pb-row-link" href={`/problems/${problem.slug}`}>
              {problem.title}
            </a>
          </h3>
          <DifficultyBadge value={problem.difficulty} />
        </div>
        <AuthorLine author={problem.author} company={problem.company} />
        <TopicChips topics={problem.topics} />
      </div>
      <div className="pb-row-side">
          <span className="pb-row-tests" title="Hidden test cases used for grading">
            {problem.hiddenTestCount} hidden test{problem.hiddenTestCount === 1 ? "" : "s"}
          </span>
          {user.role === "job_seeker" ? (
            <BookmarkButton
              key={`${problem._id}-${problem.bookmarked}`}
              problem={problem}
              compact
              onChange={onSavedChange}
            />
          ) : (
            <SavedCount count={problem.bookmarkCount} />
          )}
      </div>
    </li>
  );
}

export default function BrowsePage({ user }) {
  const [filters, setFilters] = useState(readFilters);
  const [searchText, setSearchText] = useState(filters.search);
  const [meta, setMeta] = useState({ topics: [] });
  const [companies, setCompanies] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const isReferrer = user.role === "referrer";
  const canAdd = isReferrer && user.verificationStatus === "approved";

  useEffect(() => {
    problemApi.meta().then(setMeta).catch(() => {});
    companiesApi()
      .then((data) => setCompanies(data.companies || []))
      .catch(() => {});
  }, []);

  // Wait a moment after typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.search === searchText.trim() ? current : { ...current, search: searchText.trim(), page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const load = useCallback(async () => {
    writeFilters(filters);
    setLoading(true);
    setError("");
    try {
      const data = await problemApi.list({
        search: filters.search,
        difficulty: filters.difficulty.join(","),
        topic: filters.topic,
        company: filters.company,
        sort: filters.sort,
        saved: filters.view === "saved" ? "true" : "",
        mine: filters.view === "mine" ? "true" : "",
        page: filters.page,
        limit: PAGE_SIZE,
      });
      setResult(data);
    } catch (requestError) {
      setError(errorText(requestError, "Could not load problems."));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const update = (changes) => setFilters((current) => ({ ...current, page: 1, ...changes }));
  const toggleDifficulty = (value) =>
    update({
      difficulty: filters.difficulty.includes(value)
        ? filters.difficulty.filter((item) => item !== value)
        : [...filters.difficulty, value],
    });

  const hasFilters =
    filters.search || filters.difficulty.length || filters.topic || filters.company;
  const clearFilters = () => {
    setSearchText("");
    update({ search: "", difficulty: [], topic: "", company: "" });
  };

  const views = useMemo(() => {
    if (user.role === "job_seeker") return [["all", "All problems"], ["saved", "Saved"]];
    if (isReferrer) return [["all", "All problems"], ["mine", "My problems"]];
    return [["all", "All problems"]];
  }, [user.role, isReferrer]);

  const emptyMessage =
    filters.view === "saved"
      ? "You haven't saved any problems yet. Use the bookmark on a problem to keep it here."
      : filters.view === "mine"
        ? "You haven't added a problem yet."
        : hasFilters
          ? "No problems match these filters."
          : "No problems yet.";

  return (
    <PageShell
      user={user}
      title="Coding Problem Bank"
      description="Interview-style problems posted by verified engineers at tech companies in Bangladesh."
    >
      <div className="pb-browse-top">
        <div className="cw-tabs pb-views" role="tablist">
          {views.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filters.view === key}
              className={`cw-tab${filters.view === key ? " cw-tab--active" : ""}`}
              onClick={() => update({ view: key })}
            >
              {label}
            </button>
          ))}
        </div>
        {canAdd && (
          <a className="primary-button primary-button--link pb-add" href="/problems/new">
            + Add problem
          </a>
        )}
      </div>

      {isReferrer && !canAdd && (
        <div className="cw-notice cw-notice--pending">
          You can browse problems now. Adding problems unlocks once an admin verifies your
          referrer account.
        </div>
      )}

      <section className="pb-filters" aria-label="Search and filters">
        <input
          className="text-input pb-search"
          type="search"
          placeholder="Search by title"
          aria-label="Search by title"
          maxLength={100}
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        <div className="pb-chip-group" role="group" aria-label="Difficulty">
          {DIFFICULTIES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filters.difficulty.includes(value)}
              className={`pb-chip pb-chip--${value.toLowerCase()}${filters.difficulty.includes(value) ? " pb-chip--on" : ""}`}
              onClick={() => toggleDifficulty(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <select
          className="text-input"
          aria-label="Topic"
          value={filters.topic}
          onChange={(event) => update({ topic: event.target.value })}
        >
          <option value="">All topics</option>
          {meta.topics.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>
        <select
          className="text-input"
          aria-label="Company"
          value={filters.company}
          onChange={(event) => update({ company: event.target.value })}
        >
          <option value="">All companies</option>
          {companies.map((company) => (
            <option key={company._id} value={company._id}>
              {company.name}
            </option>
          ))}
        </select>
        <select
          className="text-input"
          aria-label="Sort"
          value={filters.sort}
          onChange={(event) => update({ sort: event.target.value })}
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </section>

      <div className="pb-summary">
        <span>
          {result ? `${result.total} problem${result.total === 1 ? "" : "s"}` : "Loading…"}
        </span>
        {hasFilters ? (
          <button type="button" className="pb-link-button" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>

      <Notice>{error}</Notice>

      {result && (
        <div className={loading ? "pb-loading" : undefined}>
          {result.problems.length === 0 ? (
            <div className="cw-card pb-empty">
              <p>{emptyMessage}</p>
              {filters.view === "mine" && canAdd && (
                <a className="primary-button primary-button--link" href="/problems/new">
                  Add your first problem
                </a>
              )}
            </div>
          ) : (
            <ul className="pb-list">
              {result.problems.map((problem) => (
                <ProblemRow
                  key={problem._id}
                  problem={problem}
                  user={user}
                  onSavedChange={() => {
                    if (filters.view === "saved") load();
                  }}
                />
              ))}
            </ul>
          )}

          {result.pages > 1 && (
            <nav className="pb-pager" aria-label="Pages">
              <button
                type="button"
                className="cw-button"
                disabled={filters.page <= 1}
                onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}
              >
                ← Previous
              </button>
              <span>
                Page {result.page} of {result.pages}
              </span>
              <button
                type="button"
                className="cw-button"
                disabled={filters.page >= result.pages}
                onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}
              >
                Next →
              </button>
            </nav>
          )}
        </div>
      )}
    </PageShell>
  );
}
