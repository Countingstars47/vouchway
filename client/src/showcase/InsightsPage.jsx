import { useEffect, useState } from "react";
import { useSessionUser } from "../common/session.js";
import { showcaseApi } from "./api";
import Layout, { ErrorNote, cardClass, formatDate } from "./Layout";
import VisitChart from "./VisitChart";
import { rememberOwnShowcase } from "./visits";

function Total({ label, days, period }) {
  const change = period.current - period.previous;
  return (
    <div className={cardClass}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-4xl font-semibold">{period.current}</p>
      <p className={`mt-1 text-sm ${change > 0 ? "text-emerald-700" : change < 0 ? "text-red-700" : "text-slate-500"}`}>
        {change === 0 ? "Same as" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than`} the {days} days before ({period.previous})
      </p>
    </div>
  );
}

// /showcase/insights - who is visiting my showcase.
function InsightsPage() {
  const user = useSessionUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const isSeeker = user?.role === "job_seeker";

  useEffect(() => {
    if (!isSeeker) return;
    rememberOwnShowcase(user.username);
    showcaseApi.insights().then(setData).catch((err) => setError(err.message));
  }, [isSeeker, user]);

  if (!user) return null;

  return (
    <Layout
      backHref="/showcase"
      backLabel="My showcase"
      title="Showcase insights"
      intro="Visits to your public showcase. Your own visits are not counted, and reloading within half an hour counts once."
    >
      <ErrorNote>{isSeeker ? error : "Only job seekers have a showcase."}</ErrorNote>
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Total label="Visits in the last 7 days" days={7} period={data.last7} />
            <Total label="Visits in the last 30 days" days={30} period={data.last30} />
          </div>

          <section className={cardClass}>
            <h2 className="mb-3 text-lg font-semibold">Visits per week</h2>
            <VisitChart weeks={data.weeks} />
          </section>

          <section className={cardClass}>
            <h2 className="text-lg font-semibold">Verified referrers who visited</h2>
            {data.referrers.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">None yet. Share your showcase link to reach people who can refer you.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.referrers.map((referrer) => (
                  <li key={referrer._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-semibold">{referrer.fullName}</p>
                      <p className="text-sm text-slate-500">{referrer.jobTitle ? `${referrer.jobTitle} · ` : ""}{referrer.company}</p>
                    </div>
                    <p className="text-sm text-slate-500">
                      {formatDate(referrer.lastVisit)}{referrer.visits > 1 ? ` · ${referrer.visits} visits` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </Layout>
  );
}

export default InsightsPage;
