import "./coding.css";

// Dashboard card for the Coding Problem Bank (job seekers and referrers).
export default function CodingDashboardCard({ user }) {
  if (user.role !== "job_seeker" && user.role !== "referrer") return null;
  const seeker = user.role === "job_seeker";

  return (
    <article className="dashboard-feature-card">
      <span className="dashboard-feature-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M8.5 8l-4 4 4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <h2>Coding Problem Bank</h2>
      <p>
        {seeker
          ? "Practice interview problems posted by verified engineers, and save the ones you want to revisit."
          : "Share the kind of problems your team asks in interviews, tagged with your company."}
      </p>
      <a className="dashboard-feature-button" href={seeker ? "/problems" : "/problems?view=mine"}>
        {seeker ? "Browse problems" : "Open problem bank"}
      </a>
    </article>
  );
}
