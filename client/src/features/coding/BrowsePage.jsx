import { useCallback, useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { problemApi } from "./api.js";
import { BookmarkButton, DifficultyText, Icon, Notice, TestedBadge, TopicChips, VerifiedMark, errorText } from "./ui.jsx";

const PAGE_SIZE = 15;
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const SORTS = {
  newest: "Newest",
  saved: "Most saved",
  easiest: "Easiest first",
  hardest: "Hardest first",
  oldest: "Oldest",
};

// Filters live in the address bar, so a filtered list can be refreshed, shared or returned to.
function readFilters() {
  const params = new URLSearchParams(window.location.search);
  return {
    search: params.get("search") || "",
    difficulty: (params.get("difficulty") || "").split(",").filter((value) => DIFFICULTIES.includes(value)),
    topic: params.get("topic") || "",
    company: params.get("company") || "",
    sort: SORTS[params.get("sort")] ? params.get("sort") : "newest",
    view: ["saved", "solved", "mine"].includes(params.get("view")) ? params.get("view") : "all",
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

function FacetButton({ active, count, onClick, children, dot }) {
  return (
    <button type="button" className={`pb-facet-item${active ? " pb-facet-item--on" : ""}`} aria-pressed={active} onClick={onClick}>
      {dot && <span className={`pb-dot pb-dot--${dot}`} aria-hidden="true" />}
      <span className="pb-facet-label">{children}</span>
      <span className="pb-facet-count">{count}</span>
    </button>
  );
}

function Sidebar({ user, facets, filters, update, toggleDifficulty }) {
  const views = [["all", "All problems", facets?.total]];
  if (user.role === "job_seeker") views.push(["saved", "Saved", facets?.saved], ["solved", "Solved", facets?.solved]);
  if (user.role === "referrer") views.push(["mine", "My problems", facets?.mine]);

  const topics = facets
    ? Object.entries(facets.topics).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    : [];

  return (
    <aside className="pb-sidebar" aria-label="Filters">
      <nav className="pb-facet pb-views">
        {views.map(([key, label, count]) => (
          <FacetButton key={key} active={filters.view === key} count={count ?? "–"} onClick={() => update({ view: key })}>
            {label}
          </FacetButton>
        ))}
      </nav>

      <section className="pb-facet">
        <h3>Difficulty</h3>
        {DIFFICULTIES.map((value) => (
          <FacetButton
            key={value}
            dot={value.toLowerCase()}
            active={filters.difficulty.includes(value)}
            count={facets?.difficulties[value] ?? "–"}
            onClick={() => toggleDifficulty(value)}
          >
            {value}
          </FacetButton>
        ))}
      </section>

      <section className="pb-facet">
        <h3>Topics</h3>
        {topics.map(([topic, count]) => (
          <FacetButton key={topic} active={filters.topic === topic} count={count} onClick={() => update({ topic: filters.topic === topic ? "" : topic })}>
            {topic}
          </FacetButton>
        ))}
        {facets && topics.length === 0 && <p className="pb-facet-empty">No topics yet</p>}
      </section>

      <section className="pb-facet">
        <h3>Companies</h3>
        {(facets?.companies || []).map((company) => (
          <FacetButton
            key={company._id}
            active={filters.company === company._id}
            count={company.count}
            onClick={() => update({ company: filters.company === company._id ? "" : company._id })}
          >
            {company.name}
          </FacetButton>
        ))}
        {facets && facets.companies.length === 0 && <p className="pb-facet-empty">No companies yet</p>}
      </section>
    </aside>
  );
}

function ProblemRow({ problem, user, onSavedChange }) {
  return (
    <div className="pb-row" role="row">
      {user.role === "job_seeker" && (
        <div className="pb-cell pb-cell--save" role="cell">
          <BookmarkButton key={`${problem._id}-${problem.bookmarked}`} problem={problem} variant="icon" onChange={onSavedChange} />
        </div>
      )}
      <div className="pb-cell pb-cell--title" role="cell">
        {/* The link covers the whole row (see .pb-row-link::after). */}
        <div className="pb-row-title">
          {problem.solved && (
            <span className="pb-solved" title="You solved this">
              <Icon name="check" className="pb-icon pb-icon--tiny" />
              <span className="pb-sr-only">Solved:</span>
            </span>
          )}
          <a className="pb-row-link" href={`/problems/${problem.slug}`}>
            {problem.title}
          </a>
          {problem.testedByAuthor && <TestedBadge small />}
        </div>
        <TopicChips topics={problem.topics} small />
      </div>
      <div className="pb-cell pb-cell--difficulty" role="cell">
        <DifficultyText value={problem.difficulty} />
      </div>
      <div className="pb-cell pb-cell--company" role="cell">
        <span className="pb-company-name">{problem.company?.name}</span>
        <span className="pb-company-author">
          {problem.author?.fullName}
          {problem.author?.verified && <VerifiedMark company={problem.company?.name} />}
        </span>
      </div>
      <div className="pb-cell pb-cell--saves" role="cell" title="Saved by job seekers">
        {problem.bookmarkCount}
      </div>
    </div>
  );
}

export default function BrowsePage({ user }) {
  const [filters, setFilters] = useState(readFilters);
  const [searchText, setSearchText] = useState(filters.search);
  const [facets, setFacets] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const seeker = user.role === "job_seeker";
  const canAdd = user.role === "referrer" && user.verificationStatus === "approved";

  const loadFacets = useCallback(() => {
    problemApi.facets().then(setFacets).catch(() => {});
  }, []);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

  // Search a moment after typing stops.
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
        solved: filters.view === "solved" ? "true" : "",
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

  const companyName = facets?.companies.find((company) => company._id === filters.company)?.name;
  const pills = [
    ...(filters.search ? [[`“${filters.search}”`, () => { setSearchText(""); update({ search: "" }); }]] : []),
    ...filters.difficulty.map((value) => [value, () => toggleDifficulty(value)]),
    ...(filters.topic ? [[filters.topic, () => update({ topic: "" })]] : []),
    ...(filters.company ? [[companyName || "Company", () => update({ company: "" })]] : []),
  ];
  const clearAll = () => {
    setSearchText("");
    update({ search: "", difficulty: [], topic: "", company: "" });
  };

  const companyCount = facets?.companies.length ?? 0;
  const emptyMessage =
    pills.length > 0
      ? { title: "No problems match", text: "Try removing a filter.", action: ["Clear filters", clearAll] }
      : filters.view === "saved"
        ? { title: "Nothing saved yet", text: "Use the bookmark next to a problem to keep it here for later practice." }
        : filters.view === "solved"
          ? { title: "Nothing solved yet", text: "Open a problem and press Solve. Problems you get Accepted on show up here." }
          : filters.view === "mine"
          ? { title: "You haven't shared a problem yet", text: "Add a problem your team asks in interviews. It's tagged with your company." }
          : { title: "No problems yet", text: "Verified referrers haven't shared any problems yet." };

  return (
    <PageShell user={user}>
      <div className="pb-page">
        <header className="pb-hero">
          <div>
            <p className="pb-eyebrow">Practice</p>
            <h1 className="pb-h1">Problem Bank</h1>
            <p className="pb-sub">
              {facets
                ? `${facets.total} interview problem${facets.total === 1 ? "" : "s"} shared by verified engineers at ${companyCount} compan${companyCount === 1 ? "y" : "ies"}.`
                : "Interview problems shared by verified engineers."}
            </p>
          </div>
          <div className="pb-hero-actions">
            <label className="pb-search">
              <Icon name="search" />
              <input
                type="search"
                placeholder="Search problems by title"
                aria-label="Search problems by title"
                maxLength={100}
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
              />
            </label>
            {user.role === "job_seeker" && (
              <a className="pb-btn pb-btn--large" href="/problems/submissions">
                My submissions
              </a>
            )}
            {/* Coding progress and the weekly leaderboard (Module 3); referrers see the leaderboard */}
            <a className="pb-btn pb-btn--large" href="/progress">
              {user.role === "job_seeker" ? "My progress" : "Leaderboard"}
            </a>
            {canAdd && (
              <a className="pb-btn pb-btn--primary pb-btn--large" href="/problems/new">
                <Icon name="plus" className="pb-icon pb-icon--small" /> Add problem
              </a>
            )}
          </div>
        </header>

        {user.role === "referrer" && !canAdd && (
          <div className="cw-notice cw-notice--pending">
            You can browse now. Sharing problems unlocks once an admin verifies your referrer account.
          </div>
        )}

        <button type="button" className="pb-filters-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
          <Icon name="filter" className="pb-icon pb-icon--small" /> Filters
          {pills.length > 0 && <span className="pb-filters-count">{pills.length}</span>}
        </button>

        <div className={`pb-layout${filtersOpen ? " pb-layout--filters-open" : ""}`}>
          <Sidebar user={user} facets={facets} filters={filters} update={update} toggleDifficulty={toggleDifficulty} />

          <section className="pb-results" aria-label="Problems">
            <div className="pb-results-bar">
              <div className="pb-results-info">
                <strong>{result ? `${result.total} problem${result.total === 1 ? "" : "s"}` : "Loading…"}</strong>
                {pills.map(([label, remove]) => (
                  <button key={label} type="button" className="pb-pill" onClick={remove} aria-label={`Remove filter ${label}`}>
                    {label} <Icon name="close" className="pb-icon pb-icon--tiny" />
                  </button>
                ))}
                {pills.length > 1 && (
                  <button type="button" className="pb-text-button" onClick={clearAll}>
                    Clear all
                  </button>
                )}
              </div>
              <label className="pb-sort">
                Sort
                <select value={filters.sort} onChange={(event) => update({ sort: event.target.value })}>
                  {Object.entries(SORTS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <Notice>{error}</Notice>

            {result && result.problems.length === 0 && (
              <div className="pb-panel pb-empty">
                <h2>{emptyMessage.title}</h2>
                <p>{emptyMessage.text}</p>
                {emptyMessage.action && (
                  <button type="button" className="pb-btn" onClick={emptyMessage.action[1]}>
                    {emptyMessage.action[0]}
                  </button>
                )}
                {filters.view === "mine" && canAdd && pills.length === 0 && (
                  <a className="pb-btn pb-btn--primary" href="/problems/new">Add your first problem</a>
                )}
              </div>
            )}

            {result && result.problems.length > 0 && (
              <div className={`pb-table${seeker ? " pb-table--seeker" : ""}${loading ? " pb-table--loading" : ""}`} role="table" aria-label="Problems">
                <div className="pb-row pb-row--head" role="row">
                  {seeker && <span className="pb-cell pb-cell--save" role="columnheader"><span className="pb-sr-only">Saved</span></span>}
                  <span className="pb-cell pb-cell--title" role="columnheader">Problem</span>
                  <span className="pb-cell pb-cell--difficulty" role="columnheader">Difficulty</span>
                  <span className="pb-cell pb-cell--company" role="columnheader">Company</span>
                  <span className="pb-cell pb-cell--saves" role="columnheader">Saves</span>
                </div>
                {result.problems.map((problem) => (
                  <ProblemRow
                    key={problem._id}
                    problem={problem}
                    user={user}
                    onSavedChange={() => {
                      loadFacets();
                      if (filters.view === "saved") load();
                    }}
                  />
                ))}
              </div>
            )}

            {!result && !error && (
              <div className="pb-table">
                {[1, 2, 3, 4].map((key) => (
                  <div key={key} className="pb-skeleton pb-skeleton--row" />
                ))}
              </div>
            )}

            {result && result.pages > 1 && (
              <nav className="pb-pager" aria-label="Pages">
                <button type="button" className="pb-btn" disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>
                  Previous
                </button>
                <span>
                  Page {result.page} of {result.pages}
                </span>
                <button type="button" className="pb-btn" disabled={filters.page >= result.pages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>
                  Next
                </button>
              </nav>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
