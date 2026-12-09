import { useEffect, useState } from "react";
import { getToken, showcaseApi } from "./api";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

function GitHubImport() {
  const [username, setUsername] = useState("");
  const [repos, setRepos] = useState([]);
  const [searched, setSearched] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    showcaseApi.me().then(({ user }) => {
      if (user.role !== "job_seeker") setError("Only job seekers can import projects.");
    }).catch((err) => {
      if (err.status === 401) window.location.replace("/login");
    });
  }, []);

  const find = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone(null);
    try {
      const data = await showcaseApi.githubRepos(username.trim());
      setRepos(data.repos);
      setSearched(username.trim());
      setSelected(new Set());
    } catch (err) {
      setRepos([]);
      setSearched("");
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (name) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setSelected(next);
  };

  const importSelected = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await showcaseApi.githubImport(searched, [...selected]);
      setDone(result);
      const data = await showcaseApi.githubRepos(searched);
      setRepos(data.repos);
      setSelected(new Set());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <a className="text-2xl font-bold tracking-tight text-emerald-800" href="/">
          VouchWay<span className="text-emerald-500">.</span>
        </a>
        <a className="text-sm font-medium text-slate-600 hover:underline" href="/showcase">← My showcase</a>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-6 pb-20">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Import from GitHub</h1>
          <p className="mt-2 text-slate-600">
            Enter your GitHub username, pick the projects to add, and VouchWay copies the start of each
            README into the description. You can edit it afterwards.
          </p>
        </div>

        <form onSubmit={find} className="flex flex-wrap items-end gap-3 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
          <label className="min-w-56 flex-1 text-sm font-medium text-slate-700">
            GitHub username
            <input
              required
              maxLength={39}
              className={`${inputClass} mt-1`}
              placeholder="octocat"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <button disabled={busy} className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
            {busy ? "Loading…" : "Find my projects"}
          </button>
        </form>

        {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {done && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Added {done.imported} {done.imported === 1 ? "project" : "projects"} to your showcase
            {done.skipped ? ` (${done.skipped} already there)` : ""}.{" "}
            <a className="font-medium underline" href="/showcase">Go to my showcase</a>
          </p>
        )}

        {searched && repos.length === 0 && !error && (
          <p className="text-sm text-slate-500">@{searched} has no public projects (forks are skipped).</p>
        )}

        {repos.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">@{searched}: {repos.length} public projects</h2>
              <button
                onClick={importSelected}
                disabled={busy || selected.size === 0}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Add {selected.size || ""} selected to showcase
              </button>
            </div>
            {repos.map((repo) => (
              <label
                key={repo.id}
                className={`flex gap-3 rounded-xl border bg-white p-4 ${repo.alreadyAdded ? "border-slate-200 opacity-60" : "cursor-pointer border-slate-200 hover:border-emerald-300"}`}
              >
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  disabled={repo.alreadyAdded}
                  checked={selected.has(repo.name)}
                  onChange={() => toggle(repo.name)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{repo.name}</span>
                    {repo.alreadyAdded && <span className="text-xs font-medium text-emerald-700">Already in showcase</span>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{repo.description || "No description."}</p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>{repo.language || "No language"}</span>
                    <span>★ {repo.stars}</span>
                    <span>Updated {formatDate(repo.pushedAt)}</span>
                  </p>
                </div>
              </label>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

export default GitHubImport;
