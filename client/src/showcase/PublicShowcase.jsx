import { useEffect, useState } from "react";
import { showcaseApi } from "./api";
import LanguageChart from "./LanguageChart";
import VouchCard from "./VouchCard";
import { recordShowcaseVisit } from "./visits";

function PublicShowcase({ username }) {
  const [state, setState] = useState({ loading: true, projects: [], profile: null, error: "" });

  useEffect(() => {
    showcaseApi
      .getPublic(username)
      .then((data) => {
        setState({ loading: false, projects: data.projects, profile: data, error: "" });
        recordShowcaseVisit(username);
      })
      .catch((error) => setState({ loading: false, projects: [], profile: null, error: error.message }));
  }, [username]);

  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
        <a className="text-2xl font-bold tracking-tight text-emerald-800" href="/">
          VouchWay<span className="text-emerald-500">.</span>
        </a>
      </header>

      <section className="mx-auto max-w-4xl px-6 pb-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
          Project showcase
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">
          {state.profile?.fullName || `@${username}`}
        </h1>
        <p className="mt-1 text-slate-500">
          @{username}
          {state.profile?.headline ? ` · ${state.profile.headline}` : ""}
        </p>

        {state.loading && <p className="mt-10 text-slate-500">Loading…</p>}
        {state.error && (
          <p className="mt-10 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {state.error}
          </p>
        )}
        {!state.loading && !state.error && state.projects.length === 0 && (
          <p className="mt-10 text-slate-500">No projects published yet.</p>
        )}

        {state.profile?.vouches?.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold">Vouches</h2>
            <div className="mt-4 grid gap-4">
              {state.profile.vouches.map((vouch) => (
                <VouchCard key={vouch._id} vouch={vouch} />
              ))}
            </div>
          </section>
        )}

        <div className="mt-10">
          <LanguageChart languages={state.profile?.topLanguages} />
        </div>

        <div className="mt-6 grid gap-6">
          {state.projects.map((project) => (
            <article
              key={project._id}
              className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">{project.title}</h2>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium capitalize text-emerald-800">
                  {project.role}
                </span>
              </div>
              <dl className="mt-4 space-y-3 text-sm leading-6 text-slate-700">
                <div>
                  <dt className="font-semibold text-slate-900">Problem it solves</dt>
                  <dd>{project.problem}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-900">What I built</dt>
                  <dd>{project.built}</dd>
                </div>
              </dl>
              {project.technologies.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {project.technologies.map((tech) => (
                    <li
                      key={tech}
                      className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      {tech}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-medium">
                {project.source === "github" && (
                  <span className="font-normal text-slate-500">
                    ★ {project.github?.stars ?? 0}
                    {project.github?.pushedAt
                      ? ` · updated ${new Date(project.github.pushedAt).toLocaleDateString()}`
                      : ""}
                  </span>
                )}
                {project.liveUrl && (
                  <a className="text-emerald-700 hover:underline" href={project.liveUrl} target="_blank" rel="noreferrer">
                    Live project ↗
                  </a>
                )}
                {project.codeUrl && (
                  <a className="text-emerald-700 hover:underline" href={project.codeUrl} target="_blank" rel="noreferrer">
                    Code ↗
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

export default PublicShowcase;
