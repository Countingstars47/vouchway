import { useEffect, useState } from "react";
import { mockApi } from "./api.js";
import { formatSlot } from "./ui.jsx";

// Dashboard card for mock interviews (job seekers and verified referrers): what needs doing next.
export default function MockInterviewDashboardCard({ user }) {
  const seeker = user.role === "job_seeker";
  const verifiedReferrer = user.role === "referrer" && user.verificationStatus === "approved";
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!seeker && !verifiedReferrer) return undefined;
    let active = true;
    mockApi
      .list()
      .then(({ interviews }) => {
        if (!active) return;
        const next = interviews
          .filter((item) => item.status === "accepted")
          .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0];
        setSummary({
          invitations: interviews.filter((item) => item.status === "invited" && seeker).length,
          scorecards: interviews.filter((item) => item.scorecardDue).length,
          next,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [seeker, verifiedReferrer]);

  if (!seeker && !verifiedReferrer) return null;
  const lines = [];
  if (summary?.invitations) lines.push(`${summary.invitations} invitation${summary.invitations === 1 ? "" : "s"} waiting for your answer.`);
  if (summary?.scorecards) lines.push(`${summary.scorecards} scorecard${summary.scorecards === 1 ? "" : "s"} to fill in.`);
  if (summary?.next) lines.push(`Next: ${formatSlot(summary.next.startsAt)}.`);

  return (
    <article className="dashboard-feature-card">
      <span className="dashboard-feature-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M4 6.5A1.5 1.5 0 015.5 5h13A1.5 1.5 0 0120 6.5v8a1.5 1.5 0 01-1.5 1.5H13l-4 3v-3H5.5A1.5 1.5 0 014 14.5v-8zM9.5 9l-2 1.75 2 1.75M14.5 9l2 1.75-2 1.75"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <h2>Mock interviews</h2>
      <p>
        {lines.length
          ? lines.join(" ")
          : seeker
            ? "Live coding interviews with verified engineers, and a scorecard afterwards."
            : "Interview job seekers on a Problem Bank problem in a shared editor before you refer them."}
      </p>
      <a className="dashboard-feature-button" href="/mock-interviews">
        Open mock interviews
      </a>
    </article>
  );
}
