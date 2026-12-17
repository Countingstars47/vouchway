import { useCallback, useEffect, useState } from "react";
import { useSessionUser } from "../common/session.js";
import { showcaseApi } from "./api";
import Layout, { ErrorNote, cardClass, formatDate, inputClass, plainButton, primaryButton } from "./Layout";
import { RELATIONSHIPS } from "./vouchText";

const STATUS = {
  pending: ["Waiting for answer", "bg-amber-50 text-amber-800"],
  accepted: ["Accepted", "bg-emerald-50 text-emerald-800"],
  declined: ["Declined", "bg-red-50 text-red-700"],
};

// /showcase/vouches - job seekers ask verified referrers for vouches.
function VouchesPage() {
  const user = useSessionUser();
  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [referrer, setReferrer] = useState(null);
  const [subject, setSubject] = useState("");
  const [skill, setSkill] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isSeeker = user?.role === "job_seeker";

  const load = useCallback(async () => {
    try {
      const [mine, showcase] = await Promise.all([showcaseApi.vouches(), showcaseApi.listMine()]);
      setData(mine);
      setProjects(showcase.projects.filter((project) => project.isPublished && !project.isHidden));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (isSeeker) load();
  }, [isSeeker, load]);

  // Search as the seeker types.
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      showcaseApi
        .searchReferrers(query.trim())
        .then((response) => active && setResults(response.referrers))
        .catch((err) => active && setError(err.message))
        .finally(() => active && setSearching(false));
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const run = async (action, message = "") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(message);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const body = { referrerId: referrer._id, ...(subject === "skill" ? { skill } : { projectId: subject }) };
    run(async () => {
      await showcaseApi.requestVouch(body);
      setReferrer(null);
      setQuery("");
      setSubject("");
      setSkill("");
    }, `Request sent to ${referrer.fullName}.`);
  };

  if (!user) return null;
  if (!isSeeker) {
    return (
      <Layout backHref="/dashboard" backLabel="Dashboard" title="Vouches">
        <ErrorNote>Only job seekers can ask for vouches.</ErrorNote>
      </Layout>
    );
  }

  const full = data && data.pending >= data.limits.maxPending;

  return (
    <Layout
      backHref="/showcase"
      backLabel="My showcase"
      title="Vouches"
      intro="Ask a verified employee who knows your work to write a short recommendation. Accepted vouches appear on your showcase."
    >
      <ErrorNote>{error}</ErrorNote>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <section className={cardClass}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Ask for a vouch</h2>
          {data && <p className="text-sm text-slate-500">{data.pending} of {data.limits.maxPending} requests waiting</p>}
        </div>

        {full ? (
          <p className="mt-3 text-sm text-slate-600">
            You have {data.limits.maxPending} requests waiting. Wait for an answer or withdraw one below.
          </p>
        ) : !referrer ? (
          <div className="mt-4">
            <label className="block text-sm font-medium text-slate-700">
              Search by referrer name or company
              <input
                className={`${inputClass} mt-1`}
                value={query}
                maxLength={80}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. Brain Station 23"
              />
            </label>
            <ul className="mt-3 space-y-2">
              {results.map((person) => (
                <li key={person._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold">{person.fullName}</p>
                    <p className="text-xs text-slate-500">{person.jobTitle} · {person.company} · ✓ Verified</p>
                  </div>
                  {person.full ? (
                    <span className="text-xs text-slate-500">No vouches left this month</span>
                  ) : (
                    <button type="button" className={plainButton} onClick={() => setReferrer(person)}>Choose</button>
                  )}
                </li>
              ))}
            </ul>
            {query.trim().length >= 2 && !searching && results.length === 0 && (
              <p className="mt-2 text-sm text-slate-500">No verified referrer matches that.</p>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-3 text-sm">
              <span><strong>{referrer.fullName}</strong> · {referrer.jobTitle} · {referrer.company}</span>
              <button type="button" className={plainButton} onClick={() => setReferrer(null)}>Change</button>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              What should they vouch for?
              <select required className={`${inputClass} mt-1`} value={subject} onChange={(event) => setSubject(event.target.value)}>
                <option value="">Choose a project or a skill</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>Project: {project.title}</option>
                ))}
                <option value="skill">A skill…</option>
              </select>
            </label>
            {subject === "skill" && (
              <label className="block text-sm font-medium text-slate-700">
                Skill
                <input required maxLength={60} className={`${inputClass} mt-1`} value={skill} onChange={(event) => setSkill(event.target.value)} placeholder="e.g. React" />
              </label>
            )}
            {projects.length === 0 && (
              <p className="text-xs text-slate-500">To pick a project, publish one on <a className="underline" href="/showcase">your showcase</a> first.</p>
            )}
            <button disabled={busy} className={primaryButton}>Send request</button>
          </form>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your vouches and requests</h2>
        {data?.vouches.length === 0 && <p className="text-sm text-slate-500">Nothing yet.</p>}
        {data?.vouches.map((vouch) => (
          <article key={vouch._id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{vouch.referrer?.fullName || "Removed account"}</h3>
                <p className="text-xs text-slate-500">
                  {vouch.referrer?.company ? `${vouch.referrer.company} · ` : ""}
                  {vouch.subjectType === "project" ? "Project" : "Skill"}: {vouch.subject} · Asked {formatDate(vouch.createdAt)}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS[vouch.status][1]}`}>{STATUS[vouch.status][0]}</span>
            </div>
            {vouch.status === "accepted" && (
              <>
                <p className="mt-3 text-sm text-slate-700 [overflow-wrap:anywhere]">“{vouch.recommendation}”</p>
                <p className="mt-1 text-xs text-slate-500">{RELATIONSHIPS[vouch.relationship]}</p>
              </>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {vouch.status === "accepted" && (
                <>
                  <button disabled={busy} className={plainButton} onClick={() => run(() => showcaseApi.hideVouch(vouch._id, !vouch.isHidden))}>
                    {vouch.isHidden ? "Show on showcase" : "Hide from showcase"}
                  </button>
                  <span className="text-xs text-slate-500">
                    {!vouch.referrer?.verified
                      ? "Not shown: this person is no longer a verified referrer."
                      : vouch.isHidden
                        ? "Hidden from visitors."
                        : "Visible on your showcase."}
                  </span>
                </>
              )}
              {vouch.status !== "accepted" && (
                <button disabled={busy} className={plainButton} onClick={() => run(() => showcaseApi.cancelVouch(vouch._id))}>
                  {vouch.status === "pending" ? "Withdraw request" : "Remove"}
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
    </Layout>
  );
}

export default VouchesPage;
