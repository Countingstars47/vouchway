import { lazy, Suspense } from "react";
import { useSessionUser } from "../../common/session.js";
import BrowsePage from "./BrowsePage.jsx";
import EditorPage from "./EditorPage.jsx";
import ProblemPage from "./ProblemPage.jsx";

// The Code Runner pages carry the code editor (Monaco), so they load only when opened.
const SolvePage = lazy(() => import("../code-runner/SolvePage.jsx"));
const SubmissionsPage = lazy(() => import("../code-runner/SubmissionsPage.jsx"));
const SubmissionPage = lazy(() => import("../code-runner/SubmissionPage.jsx"));

const OBJECT_ID = /^[\da-f]{24}$/i;

// Pages of the Coding Problem Bank and the Online Code Runner (Member 5):
//   /problems                    browse, search, filter, saved / solved / my problems
//   /problems/new                add a problem (verified referrers)
//   /problems/:slug              read a problem
//   /problems/:slug/edit         edit your own problem
//   /problems/:slug/solve        code editor: Run, Submit (job seekers) or test your own problem (author)
//   /problems/submissions        your submissions (job seekers)
//   /problems/submissions/:id    one submission
export default function CodingApp({ path }) {
  const user = useSessionUser();
  if (!user) return null;

  const parts = path.split("/").filter(Boolean); // ["problems", slug?, "edit" | "solve"?]
  if (parts.length === 1) return <BrowsePage user={user} />;
  if (parts[1] === "new" && parts.length === 2) return <EditorPage user={user} />;

  const page = pageFor(parts, user);
  if (page) return <Suspense fallback={<div className="pb-page" />}>{page}</Suspense>;

  const slug = decodeURIComponent(parts[1]);
  if (parts[2] === "edit" && parts.length === 3) return <EditorPage user={user} slug={slug} />;
  return <ProblemPage user={user} slug={slug} />;
}

function pageFor(parts, user) {
  if (parts[1] === "submissions") {
    if (parts.length === 2) return <SubmissionsPage user={user} />;
    if (parts.length === 3 && OBJECT_ID.test(parts[2])) return <SubmissionPage user={user} id={parts[2]} />;
  }
  if (parts[2] === "solve" && parts.length === 3) return <SolvePage user={user} slug={decodeURIComponent(parts[1])} />;
  return null;
}

export function isCodingPath(path) {
  return path === "/problems" || path.startsWith("/problems/");
}
