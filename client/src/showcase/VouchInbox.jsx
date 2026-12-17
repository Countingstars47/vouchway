import { useCallback, useEffect, useState } from "react";
import { useSessionUser } from "../common/session.js";
import { showcaseApi } from "./api";
import Layout, { ErrorNote, cardClass, formatDate, inputClass, plainButton, primaryButton } from "./Layout";
import { RELATIONSHIPS } from "./vouchText";

const MAX = 300;

function Request({ vouch, full, onDone, onError }) {
  const [writing, setWriting] = useState(false);
  const [relationship, setRelationship] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const act = async (action) => {
    setBusy(true);
    try {
      await action();
      onError("");
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
      await onDone();
    }
  };

  const submit = (event) => {
    event.preventDefault();
    act(() => showcaseApi.acceptVouch(vouch._id, { relationship, recommendation: text }));
  };

  const { seeker, project } = vouch;
  return (
    <article className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{seeker.fullName}</h3>
          <p className="text-sm text-slate-500">
            {seeker.headline ? `${seeker.headline} · ` : ""}Asked {formatDate(vouch.createdAt)}
          </p>
        </div>
        {/* Same tab, so the visit is recorded as yours. */}
        <a className="text-sm font-medium text-emerald-700 hover:underline" href={`/u/${seeker.username}`}>View showcase →</a>
      </div>

      <p className="mt-3 text-sm">
        Wants you to vouch for {vouch.subjectType === "project" ? "the project" : "the skill"} <strong>{vouch.subject}</strong>.
      </p>
      {project && (
        <div className="mt-2 space-y-1 rounded-xl bg-stone-50 p-3 text-sm text-slate-700 [overflow-wrap:anywhere]">
          <p>{project.built}</p>
          {project.technologies.length > 0 && <p className="text-xs text-slate-500">{project.technologies.join(", ")}</p>}
          <p className="flex gap-4 font-medium text-emerald-700">
            {project.liveUrl && <a className="hover:underline" href={project.liveUrl} target="_blank" rel="noreferrer">Live project ↗</a>}
            {project.codeUrl && <a className="hover:underline" href={project.codeUrl} target="_blank" rel="noreferrer">Code ↗</a>}
          </p>
        </div>
      )}

      {!writing ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className={primaryButton} disabled={busy || full} onClick={() => setWriting(true)}>Accept and write</button>
          <button className={plainButton} disabled={busy} onClick={() => window.confirm(`Decline ${seeker.fullName}'s request?`) && act(() => showcaseApi.declineVouch(vouch._id))}>
            Decline
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-medium text-slate-700">
            How do you know them?
            <select required className={`${inputClass} mt-1`} value={relationship} onChange={(event) => setRelationship(event.target.value)}>
              <option value="">Choose one</option>
              {Object.entries(RELATIONSHIPS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Your recommendation
            <textarea required rows={4} maxLength={MAX} className={`${inputClass} mt-1`} value={text} onChange={(event) => setText(event.target.value)} />
          </label>
          <p className="text-xs text-slate-500">{text.length}/{MAX} characters. It appears publicly with your name and company.</p>
          <div className="flex gap-3">
            <button disabled={busy} className={primaryButton}>Publish vouch</button>
            <button type="button" className={plainButton} onClick={() => setWriting(false)}>Cancel</button>
          </div>
        </form>
      )}
    </article>
  );
}

// /vouches - verified referrers answer vouch requests.
function VouchInbox() {
  const user = useSessionUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const verified = user?.role === "referrer" && user.verificationStatus === "approved";

  const load = useCallback(async () => {
    try {
      setData(await showcaseApi.vouchInbox());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (verified) load();
  }, [verified, load]);

  if (!user) return null;
  if (!verified) {
    return (
      <Layout backHref="/dashboard" backLabel="Dashboard" title="Vouch requests">
        <ErrorNote>Only verified referrers can give vouches.</ErrorNote>
      </Layout>
    );
  }

  const waiting = data?.vouches.filter((vouch) => vouch.status === "pending") || [];
  const answered = data?.vouches.filter((vouch) => vouch.status !== "pending") || [];
  const full = data && data.givenThisMonth >= data.limits.maxPerMonth;

  return (
    <Layout
      backHref="/dashboard"
      backLabel="Dashboard"
      title="Vouch requests"
      intro="Job seekers who want a short recommendation from you. Only vouch for work you actually know."
    >
      <ErrorNote>{error}</ErrorNote>
      {data && (
        <p className="text-sm text-slate-600">
          <strong>{data.givenThisMonth} of {data.limits.maxPerMonth}</strong> vouches given this month.
          {full ? " You can accept again next month." : ""}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Waiting for you</h2>
        {data && waiting.length === 0 && <p className="text-sm text-slate-500">No requests waiting.</p>}
        {waiting.map((vouch) => (
          <Request key={vouch._id} vouch={vouch} full={full} onDone={load} onError={setError} />
        ))}
      </section>

      {answered.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Answered</h2>
          {answered.map((vouch) => (
            <article key={vouch._id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <p className="font-semibold">{vouch.seeker.fullName} · {vouch.subject}</p>
              <p className="text-xs text-slate-500">
                {vouch.status === "accepted" ? `Vouched (${RELATIONSHIPS[vouch.relationship].toLowerCase()})` : "Declined"} · {formatDate(vouch.respondedAt)}
              </p>
              {vouch.recommendation && <p className="mt-2 text-slate-700 [overflow-wrap:anywhere]">“{vouch.recommendation}”</p>}
            </article>
          ))}
        </section>
      )}
    </Layout>
  );
}

export default VouchInbox;
