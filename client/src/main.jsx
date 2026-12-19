import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import PublicShowcase from "./showcase/PublicShowcase.jsx";
import ShowcaseManager from "./showcase/ShowcaseManager.jsx";
import GitHubImport from "./showcase/GitHubImport.jsx";
import VouchesPage from "./showcase/VouchesPage.jsx";
import VouchInbox from "./showcase/VouchInbox.jsx";
import InsightsPage from "./showcase/InsightsPage.jsx";
import { answerLoginRequests } from "./showcase/visits.js";
import ProfilePage from "./common/ProfilePage.jsx";
import AdminPage from "./common/AdminPage.jsx";
import CodingApp, { isCodingPath } from "./features/coding/CodingApp.jsx";
import ReferralsApp, { isReferralsPath } from "./features/referrals/ReferralsApp.jsx";
import MockInterviewsApp, { isMockInterviewsPath } from "./features/mock-interviews/MockInterviewsApp.jsx";
import "./index.css";

// Minimal path routing (no router dependency yet).
function Root() {
  const path = window.location.pathname;
  const publicMatch = path.match(/^\/u\/([^/]+)\/?$/);
  if (publicMatch) return <PublicShowcase username={decodeURIComponent(publicMatch[1])} />;
  if (path === "/showcase") return <ShowcaseManager />;
  if (path.replace(/\/+$/, "") === "/showcase/github") return <GitHubImport />;
  const cleanPath = path.replace(/\/+$/, "");
  if (cleanPath === "/showcase/vouches") return <VouchesPage />;
  if (cleanPath === "/showcase/insights") return <InsightsPage />;
  if (cleanPath === "/vouches") return <VouchInbox />;
  if (cleanPath === "/dashboard/profile") return <ProfilePage />;
  if (cleanPath === "/admin") return <AdminPage />;
  if (isCodingPath(cleanPath)) return <CodingApp path={cleanPath} />;
  if (isReferralsPath(cleanPath)) return <ReferralsApp path={cleanPath} />;
  if (isMockInterviewsPath(cleanPath)) return <MockInterviewsApp path={cleanPath} />;
  return <App />;
}

answerLoginRequests(); // Showcase Insights: recognise visitors who open a new tab

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
