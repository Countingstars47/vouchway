import { useSessionUser } from "../../common/session.js";
import BuilderPage from "./BuilderPage.jsx";
import InboxPage from "./InboxPage.jsx";
import InboxRequestPage from "./InboxRequestPage.jsx";
import RequestPage from "./RequestPage.jsx";
import RequestsPage from "./RequestsPage.jsx";
import StatsPage from "./StatsPage.jsx";
import TrackerPage from "./TrackerPage.jsx";
import "./referrals.css";

const OBJECT_ID = /^[\da-f]{24}$/i;

// Pages of the Referral Request Builder and the Referrer Inbox (Member 4).
//   Job seekers:          /referrals  /referrals/new  /referrals/:id  /referrals/:id/edit  /referrals/tracker
//   Verified referrers:   /referrals/inbox  /referrals/inbox/:id  /referrals/inbox/stats
export default function ReferralsApp({ path }) {
  const user = useSessionUser();
  if (!user) return null;
  const parts = path.split("/").filter(Boolean); // ["referrals", ...]

  if (parts[1] === "inbox") {
    if (user.role !== "referrer" || user.verificationStatus !== "approved") return leave(user);
    if (parts.length === 2) return <InboxPage user={user} />;
    if (parts.length === 3 && parts[2] === "stats") return <StatsPage user={user} />;
    if (parts.length === 3 && OBJECT_ID.test(parts[2])) return <InboxRequestPage user={user} id={parts[2]} />;
    window.location.replace("/referrals/inbox");
    return null;
  }

  if (user.role !== "job_seeker") return leave(user);
  if (parts.length === 1) return <RequestsPage user={user} />;
  if (parts[1] === "new" && parts.length === 2) return <BuilderPage user={user} />;
  if (parts[1] === "tracker" && parts.length === 2) return <TrackerPage user={user} />;
  if (OBJECT_ID.test(parts[1] || "")) {
    if (parts.length === 2) return <RequestPage user={user} id={parts[1]} />;
    if (parts[2] === "edit" && parts.length === 3) return <BuilderPage user={user} id={parts[1]} />;
  }
  window.location.replace("/referrals");
  return null;
}

// Sends someone to the right place for their role.
function leave(user) {
  const target =
    user.role === "admin"
      ? "/admin"
      : user.role === "referrer" && user.verificationStatus === "approved"
        ? "/referrals/inbox"
        : user.role === "job_seeker"
          ? "/referrals"
          : "/dashboard";
  window.location.replace(target);
  return null;
}

export function isReferralsPath(path) {
  return path === "/referrals" || path.startsWith("/referrals/");
}
