import "./common.css";
import { logout } from "./session.js";

// Same header and page layout as the dashboard, used by the profile and admin pages.
// Leave out `title` to skip the big heading (a page can lay out its own).
export default function PageShell({ user, title, description, backLink, children }) {
  // The same links as the dashboard header, minus the page you are on.
  const currentPath = window.location.pathname.replace(/\/+$/, "");
  const links = [
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Admin panel" }] : []),
    ...(user?.role === "admin" ? [] : [{ href: "/dashboard", label: "Dashboard" }]),
    { href: "/dashboard/profile", label: "Profile" },
  ];

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <a className="brand dashboard-brand" href="/dashboard" aria-label="VouchWay home">
          <span className="brand-symbol" aria-hidden="true">
            V
          </span>
          <span>
            VouchWay<span className="brand-period">.</span>
          </span>
        </a>
        <div className="dashboard-account">
          {user && <p className="dashboard-username">@{user.username}</p>}
          {links
            .filter((link) => link.href !== currentPath)
            .map((link) => (
              <a key={link.href} className="logout-button cw-link-button" href={link.href}>
                {link.label}
              </a>
            ))}
          <button className="logout-button" type="button" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        {(title || backLink) && (
          <div className="dashboard-heading">
            {backLink && (
              <a className="cw-back" href={backLink.href}>
                ← {backLink.label}
              </a>
            )}
            {title && <h1>{title}</h1>}
            {description && <p>{description}</p>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
