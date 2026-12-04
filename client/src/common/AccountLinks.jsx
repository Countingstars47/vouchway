import "./common.css";

export function VerificationBadge({ status }) {
  if (status === "approved") {
    return <span className="cw-badge cw-badge--verified">✓ Verified</span>;
  }
  if (status === "rejected") {
    return <span className="cw-badge cw-badge--rejected">Not approved</span>;
  }
  return <span className="cw-badge cw-badge--pending">Pending approval</span>;
}

// Shown in the dashboard header: verification badge, Profile and (for admins) Admin panel.
export function AccountLinks({ user }) {
  return (
    <>
      {user.role === "referrer" && (
        <VerificationBadge status={user.verificationStatus} />
      )}
      {user.role === "admin" && (
        <a className="logout-button cw-link-button" href="/admin">
          Admin panel
        </a>
      )}
      <a className="logout-button cw-link-button" href="/dashboard/profile">
        Profile
      </a>
    </>
  );
}

// Shown under the dashboard heading for referrers who are not approved yet, and for admins.
export function DashboardNotice({ user }) {
  if (user.role === "admin") {
    return (
      <div className="cw-notice">
        <strong>You are signed in as an admin.</strong> Approve referrers, manage
        the company list and suspend accounts in the{" "}
        <a href="/admin">admin panel</a>.
      </div>
    );
  }
  if (user.role === "referrer" && user.verificationStatus === "pending") {
    return (
      <div className="cw-notice cw-notice--pending">
        <strong>Your referrer account is waiting for admin approval.</strong>{" "}
        Referrer features unlock once an admin verifies you.
      </div>
    );
  }
  if (user.role === "referrer" && user.verificationStatus === "rejected") {
    return (
      <div className="cw-notice cw-notice--rejected">
        <strong>Your referrer account was not approved.</strong> Check your
        job title and LinkedIn on your <a href="/dashboard/profile">profile</a>{" "}
        and contact an admin.
      </div>
    );
  }
  return null;
}
