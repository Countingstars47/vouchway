// Dashboard card for verified referrers (job seekers reach vouches from their showcase).
export default function VouchDashboardCard({ user }) {
  if (user.role !== "referrer" || user.verificationStatus !== "approved") return null;
  return (
    <article className="dashboard-feature-card">
      <span className="dashboard-feature-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <h2>Vouch requests</h2>
      <p>Write a short recommendation for job seekers whose work you know.</p>
      <a className="dashboard-feature-button" href="/vouches">Open vouch requests</a>
    </article>
  );
}
