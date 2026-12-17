import { useCallback, useEffect, useState } from "react";
import { getToken, showcaseApi } from "./api";
import LanguageChart from "./LanguageChart";
import { rememberOwnShowcase } from "./visits";

const EMPTY = {
  title: "",
  problem: "",
  built: "",
  technologies: "",
  role: "solo",
  liveUrl: "",
  codeUrl: "",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";

function Field({ label, children }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

function ShowcaseManager() {
  const [me, setMe] = useState(null);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [topLanguages, setTopLanguages] = useState([]);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    try {
      const { user } = await showcaseApi.me();
      if (user.role !== "job_seeker") {
        setError("Only job seekers have a project showcase.");
        return;
      }
      setMe(user);
      rememberOwnShowcase(user.username);
      const data = await showcaseApi.listMine();
      setProjects(data.projects);
      setTopLanguages(data.topLanguages || []);
      setError("");
    } catch (err) {
      if (err.status === 401) {
        window.sessionStorage.removeItem("vouchway_access_token");
        window.location.replace("/login");
        return;
      }
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    try {
      await action();
      setError("");
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      if (editingId) await showcaseApi.update(editingId, form);
      else await showcaseApi.create(form);
      setForm(EMPTY);
      setEditingId(null);
    });
  };

  const startEdit = (project) => {
    setEditingId(project._id);
    setForm({ ...project, technologies: project.technologies.join(", ") });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const move = (index, direction) => {
    const next = [...projects];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setProjects(next);
    run(() => showcaseApi.reorder(next.map((p) => p._id)));
  };

  const hasGithubProjects = projects.some((project) => project.source === "github");
  const refreshGithub = async () => {
    setNotice("");
    try {
      const result = await showcaseApi.githubRefresh();
      setNotice(
        `Refreshed ${result.updated} ${result.updated === 1 ? "project" : "projects"} from GitHub` +
          (result.missing ? ` (${result.missing} no longer found on GitHub)` : "") +
          ".",
      );
      setError("");
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const publicUrl = me ? `${window.location.origin}/u/${me.username}` : "";
  const copyLink = async () => {
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <a className="text-2xl font-bold tracking-tight text-emerald-800" href="/">
          VouchWay<span className="text-emerald-500">.</span>
        </a>
        <a className="text-sm font-medium text-slate-600 hover:underline" href="/dashboard">← Dashboard</a>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-6 pb-20">
        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
        )}

        {me && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-100 bg-white p-4 text-sm">
            <span className="font-medium">Share link:</span>
            <a className="text-emerald-700 hover:underline" href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a>
            <button onClick={copyLink} className="rounded-lg border border-slate-300 px-3 py-1 font-medium">
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        )}

        <nav className="flex flex-wrap gap-3 text-sm font-medium">
          <a href="/showcase/vouches" className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-emerald-800 hover:border-emerald-400">
            Vouches
          </a>
          <a href="/showcase/insights" className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-emerald-800 hover:border-emerald-400">
            Showcase insights
          </a>
        </nav>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-100 bg-white p-4 text-sm">
          <a href="/showcase/github" className="rounded-lg bg-slate-800 px-4 py-2 font-medium !text-white">
            Import from GitHub
          </a>
          {hasGithubProjects && (
            <button onClick={refreshGithub} className="rounded-lg border border-slate-300 px-4 py-2 font-medium">
              Refresh GitHub data
            </button>
          )}
          {notice && <span className="text-emerald-700">{notice}</span>}
        </div>

        <LanguageChart languages={topLanguages} />

        <form onSubmit={submit} className="grid gap-4 rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm md:grid-cols-2">
          <h2 className="text-lg font-semibold md:col-span-2">
            {editingId ? "Edit project" : "Add a project"}
          </h2>
          <Field label="Title"><input required maxLength={120} className={inputClass} value={form.title} onChange={set("title")} /></Field>
          <Field label="Your role">
            <select className={inputClass} value={form.role} onChange={set("role")}>
              <option value="solo">Solo</option>
              <option value="team">Team</option>
            </select>
          </Field>
          <div className="md:col-span-2"><Field label="Problem it solves"><textarea required rows={2} maxLength={1000} className={inputClass} value={form.problem} onChange={set("problem")} /></Field></div>
          <div className="md:col-span-2"><Field label="What you built"><textarea required rows={3} maxLength={2000} className={inputClass} value={form.built} onChange={set("built")} /></Field></div>
          <div className="md:col-span-2"><Field label="Technologies (comma separated)"><input className={inputClass} placeholder="React, Node.js, MongoDB" value={form.technologies} onChange={set("technologies")} /></Field></div>
          <Field label="Live project link"><input type="url" className={inputClass} placeholder="https://…" value={form.liveUrl} onChange={set("liveUrl")} /></Field>
          <Field label="Code link"><input type="url" className={inputClass} placeholder="https://github.com/…" value={form.codeUrl} onChange={set("codeUrl")} /></Field>
          <div className="flex gap-3 md:col-span-2">
            <button className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white">
              {editingId ? "Save changes" : "Add project"}
            </button>
            {editingId && (
              <button type="button" className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-medium" onClick={() => { setEditingId(null); setForm(EMPTY); }}>
                Cancel
              </button>
            )}
          </div>
        </form>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Your projects</h2>
          {projects.length === 0 && <p className="text-sm text-slate-500">No projects yet.</p>}
          {projects.map((project, index) => (
            <article key={project._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col">
                <button aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)} className="px-2 text-slate-500 disabled:opacity-30">▲</button>
                <button aria-label="Move down" disabled={index === projects.length - 1} onClick={() => move(index, 1)} className="px-2 text-slate-500 disabled:opacity-30">▼</button>
              </div>
              <div className="min-w-48 flex-1">
                <h3 className="font-semibold">{project.title}</h3>
                <p className="text-xs text-slate-500">
                  {project.isPublished ? "Published" : "Draft"}
                  {project.isHidden ? " · Hidden" : ""}
                  {project.source === "github" ? ` · GitHub ★ ${project.github?.stars ?? 0}` : ""}
                </p>
              </div>
              <button className="rounded-lg border border-slate-300 px-3 py-1 text-sm" onClick={() => run(() => showcaseApi.setVisibility(project._id, { isPublished: !project.isPublished }))}>
                {project.isPublished ? "Unpublish" : "Publish"}
              </button>
              <button className="rounded-lg border border-slate-300 px-3 py-1 text-sm" onClick={() => run(() => showcaseApi.setVisibility(project._id, { isHidden: !project.isHidden }))}>
                {project.isHidden ? "Unhide" : "Hide"}
              </button>
              <button className="rounded-lg border border-slate-300 px-3 py-1 text-sm" onClick={() => startEdit(project)}>Edit</button>
              <button className="rounded-lg border border-red-200 px-3 py-1 text-sm text-red-700" onClick={() => window.confirm("Delete this project?") && run(() => showcaseApi.remove(project._id))}>
                Delete
              </button>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

export default ShowcaseManager;
