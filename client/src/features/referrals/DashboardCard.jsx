import { useEffect, useState } from "react";
import { referralApi } from "./api.js";
import "./referrals.css";

function SendIcon() {
  return (
    <span className="dashboard-feature-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M4 12l16-8-6 16-2.5-6.5L4 12zM11.5 13.5L20 4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

// Dashboard card: the Referral Request Builder for job seekers, the inbox for verified referrers.
export default function ReferralDashboardCard({ user }) {
  const verifiedReferrer = user.role === "referrer" && user.verificationStatus === "approved";
  const [waiting, setWaiting] = useState(null);

  useEffect(() => {
    if (!verifiedReferrer) return undefined;
    let active = true;
    referralApi
      .inbox("sent")
      .then((result) => active && setWaiting({ sent: result.counts.sent, toDecide: result.counts.toDecide || 0 }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [verifiedReferrer]);

  if (user.role === "job_seeker") {
    return (
      <article className="dashboard-feature-card">
        <SendIcon />
        <h2>Referral requests</h2>
        <p>
          Ask a verified employee for a referral with one short, complete request: the job, your resume, a project and two answers.
          Track every request and its result.
        </p>
        <a className="dashboard-feature-button" href="/referrals">
          Open referral requests
        </a>
      </article>
    );
  }

  if (!verifiedReferrer) return null;
  return (
    <article className="dashboard-feature-card">
      <SendIcon />
      <h2>Referral inbox</h2>
      <p>
        {waiting === null
          ? "Job seekers' referral requests to you. Accept or decline each one."
          : waiting.sent === 0
            ? "No requests waiting for your answer right now."
            : `${waiting.sent} request${waiting.sent === 1 ? "" : "s"} waiting for your answer.`}
        {waiting?.toDecide > 0 &&
          ` ${waiting.toDecide} accepted request${waiting.toDecide === 1 ? "" : "s"} to record (referred or not).`}
      </p>
      <a className="dashboard-feature-button" href="/referrals/inbox">
        Open referral inbox
      </a>
    </article>
  );
}
