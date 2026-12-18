import { lazy, Suspense } from "react";
import { useSessionUser } from "../../common/session.js";
import InterviewPage from "./InterviewPage.jsx";
import ListPage from "./ListPage.jsx";
import NewInterviewPage from "./NewInterviewPage.jsx";
import ProgressPage from "./ProgressPage.jsx";

// The room carries the code editor (Monaco), so it loads only when opened.
const RoomPage = lazy(() => import("./RoomPage.jsx"));

const OBJECT_ID = /^[\da-f]{24}$/i;

// Pages of the Live Mock Interview Room and Coding Progress (Member 5, Module 3):
//   /mock-interviews             your interviews: invitations, coming up, past
//   /mock-interviews/new         set one up (verified referrers)
//   /mock-interviews/:id         one interview: answer, cancel, join, final code, scorecard
//   /mock-interviews/:id/room    the live room
//   /progress                    coding progress and the weekly leaderboard (job seekers)
export default function MockInterviewsApp({ path }) {
  const user = useSessionUser();
  if (!user) return null;
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "progress") return <ProgressPage user={user} />;
  if (parts.length === 1) return <ListPage user={user} />;
  if (parts[1] === "new" && parts.length === 2) return <NewInterviewPage user={user} />;
  if (OBJECT_ID.test(parts[1] || "")) {
    if (parts.length === 2) return <InterviewPage user={user} id={parts[1]} />;
    if (parts.length === 3 && parts[2] === "room") {
      return (
        <Suspense fallback={<div className="pb-page" />}>
          <RoomPage user={user} id={parts[1]} />
        </Suspense>
      );
    }
  }
  return <ListPage user={user} />;
}

export function isMockInterviewsPath(path) {
  return path === "/mock-interviews" || path.startsWith("/mock-interviews/") || path === "/progress";
}
