import { useSessionUser } from "../../common/session.js";
import BrowsePage from "./BrowsePage.jsx";
import EditorPage from "./EditorPage.jsx";
import ProblemPage from "./ProblemPage.jsx";

// Pages of the Coding Problem Bank (Member 5):
//   /problems              browse, search, filter, saved / my problems
//   /problems/new          add a problem (verified referrers)
//   /problems/:slug        read a problem
//   /problems/:slug/edit   edit your own problem
export default function CodingApp({ path }) {
  const user = useSessionUser();
  if (!user) return null;

  const parts = path.split("/").filter(Boolean); // ["problems", slug?, "edit"?]
  if (parts.length === 1) return <BrowsePage user={user} />;
  if (parts[1] === "new" && parts.length === 2) return <EditorPage user={user} />;

  const slug = decodeURIComponent(parts[1]);
  if (parts[2] === "edit" && parts.length === 3) return <EditorPage user={user} slug={slug} />;
  return <ProblemPage user={user} slug={slug} />;
}

export function isCodingPath(path) {
  return path === "/problems" || path.startsWith("/problems/");
}
