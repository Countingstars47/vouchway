import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../api.js";
import { VerificationBadge } from "./AccountLinks.jsx";
import PageShell from "./PageShell.jsx";
import { authRequest, useSessionUser } from "./session.js";

const ROLE_LABELS = { job_seeker: "Job seeker", referrer: "Referrer", admin: "Admin" };

function errorText(error) {
  return error instanceof ApiError ? error.message : "Something went wrong. Check your connection.";
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Notice({ notice }) {
  if (!notice) return null;
  return (
    <div
      className={`form-notice${notice.kind === "success" ? " form-notice--success" : ""}`}
      role={notice.kind === "success" ? "status" : "alert"}
    >
      {notice.text}
    </div>
  );
}

function Table({ columns, rows, empty }) {
  return (
    <div className="cw-table-wrap">
      <table className="cw-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="cw-empty" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          ) : (
            rows
          )}
        </tbody>
      </table>
    </div>
  );
}

function PersonCell({ user }) {
  return (
    <>
      <div>{user.fullName}</div>
      <div className="cw-muted">@{user.username}</div>
    </>
  );
}

// ---------- Referrer approvals ----------
function ReferrersTab({ onPendingCount }) {
  const [status, setStatus] = useState("pending");
  const [referrers, setReferrers] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    try {
      const query = status === "all" ? "" : `?status=${status}`;
      const result = await authRequest(`/admin/referrers${query}`);
      setReferrers(result.referrers);
      const pending = await authRequest("/admin/referrers?status=pending");
      onPendingCount(pending.referrers.length);
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    }
  }, [status, onPendingCount]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(referrer, decision) {
    setBusyId(referrer._id);
    setNotice(null);
    try {
      await authRequest(`/admin/referrers/${referrer._id}/verification`, {
        method: "PATCH",
        body: { status: decision },
      });
      setNotice({
        kind: "success",
        text: `${referrer.fullName} is now ${decision === "approved" ? "verified" : "rejected"}.`,
      });
      await load();
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setBusyId("");
    }
  }

  const rows = (referrers || []).map((referrer) => (
    <tr key={referrer._id}>
      <td>
        <PersonCell user={referrer} />
      </td>
      <td>{referrer.email}</td>
      <td>
        <div>{referrer.company?.name || "—"}</div>
        <div className="cw-muted">
          {referrer.jobTitle}
          {referrer.team ? ` · ${referrer.team}` : ""}
        </div>
      </td>
      <td>
        {referrer.linkedinProfile ? (
          <a href={referrer.linkedinProfile} target="_blank" rel="noopener noreferrer">
            View profile
          </a>
        ) : (
          "—"
        )}
      </td>
      <td>{formatDate(referrer.createdAt)}</td>
      <td>
        <VerificationBadge status={referrer.verificationStatus} />
      </td>
      <td>
        <div className="cw-actions">
          <button
            className="cw-button cw-button--primary"
            type="button"
            disabled={busyId === referrer._id || referrer.verificationStatus === "approved"}
            onClick={() => decide(referrer, "approved")}
          >
            Approve
          </button>
          <button
            className="cw-button cw-button--danger"
            type="button"
            disabled={busyId === referrer._id || referrer.verificationStatus === "rejected"}
            onClick={() => decide(referrer, "rejected")}
          >
            Reject
          </button>
        </div>
      </td>
    </tr>
  ));

  return (
    <section className="cw-card" aria-label="Referrer approvals">
      <h2>Referrer approvals</h2>
      <p className="cw-card-intro">
        Check each referrer's company, job title and LinkedIn before approving. Only
        approved referrers get the Verified badge and can use referrer features.
      </p>
      <div className="cw-toolbar">
        <label className="cw-muted" htmlFor="referrer-status">
          Show
        </label>
        <select
          id="referrer-status"
          className="text-input"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="all">All referrers</option>
        </select>
      </div>
      <Notice notice={notice} />
      {referrers && (
        <Table
          columns={["Referrer", "Email", "Company and role", "LinkedIn", "Joined", "Status", "Actions"]}
          rows={rows}
          empty={status === "pending" ? "No referrers are waiting for approval." : "No referrers to show."}
        />
      )}
    </section>
  );
}

// ---------- Companies ----------
function CompanyRow({ company, onSaved, onError }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(company.name);
  const [busy, setBusy] = useState(false);

  async function save(body, successText) {
    setBusy(true);
    try {
      await authRequest(`/admin/companies/${company._id}`, { method: "PATCH", body });
      setEditing(false);
      await onSaved(successText);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr>
      <td>
        {editing ? (
          <input
            className="text-input cw-inline-input"
            value={name}
            maxLength={120}
            aria-label={`New name for ${company.name}`}
            onChange={(event) => setName(event.target.value)}
          />
        ) : (
          company.name
        )}
      </td>
      <td>{company.referrerCount}</td>
      <td>
        <span className={`cw-badge cw-badge--${company.isActive ? "active" : "inactive"}`}>
          {company.isActive ? "Active" : "Inactive"}
        </span>
      </td>
      <td>
        <div className="cw-actions">
          {editing ? (
            <>
              <button
                className="cw-button cw-button--primary"
                type="button"
                disabled={busy || !name.trim()}
                onClick={() => save({ name }, `Renamed to ${name.trim()}.`)}
              >
                Save
              </button>
              <button
                className="cw-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  setName(company.name);
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <button className="cw-button" type="button" onClick={() => setEditing(true)}>
              Rename
            </button>
          )}
          <button
            className={`cw-button${company.isActive ? " cw-button--danger" : ""}`}
            type="button"
            disabled={busy}
            onClick={() =>
              save(
                { isActive: !company.isActive },
                `${company.name} is now ${company.isActive ? "hidden from" : "shown in"} the registration list.`,
              )
            }
          >
            {company.isActive ? "Deactivate" : "Activate"}
          </button>
        </div>
      </td>
    </tr>
  );
}

function CompaniesTab() {
  const [companies, setCompanies] = useState(null);
  const [newName, setNewName] = useState("");
  const [notice, setNotice] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await authRequest("/admin/companies");
      setCompanies(result.companies);
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addCompany(event) {
    event.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    setNotice(null);
    try {
      const result = await authRequest("/admin/companies", {
        method: "POST",
        body: { name: newName },
      });
      setNewName("");
      setNotice({ kind: "success", text: `${result.company.name} added.` });
      await load();
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setAdding(false);
    }
  }

  const onSaved = async (text) => {
    setNotice({ kind: "success", text });
    await load();
  };
  const onError = (error) => setNotice({ kind: "error", text: errorText(error) });

  return (
    <section className="cw-card" aria-label="Companies">
      <h2>Company list</h2>
      <p className="cw-card-intro">
        Referrers pick their company from this list when they register. Deactivated
        companies are hidden from the list.
      </p>
      <form className="cw-toolbar" onSubmit={addCompany}>
        <input
          className="text-input cw-grow"
          placeholder="New company name"
          aria-label="New company name"
          maxLength={120}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
        />
        <button className="cw-button cw-button--primary" type="submit" disabled={adding || !newName.trim()}>
          Add company
        </button>
      </form>
      <Notice notice={notice} />
      {companies && (
        <Table
          columns={["Company", "Referrers", "Status", "Actions"]}
          rows={companies.map((company) => (
            <CompanyRow key={company._id} company={company} onSaved={onSaved} onError={onError} />
          ))}
          empty="No companies yet. Add the first one above."
        />
      )}
    </section>
  );
}

// ---------- Users ----------
function UsersTab({ currentUserId }) {
  const [filters, setFilters] = useState({ search: "", role: "", status: "" });
  const [users, setUsers] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.role) params.set("role", filters.role);
    if (filters.status) params.set("status", filters.status);
    try {
      const query = params.toString();
      const result = await authRequest(`/admin/users${query ? `?${query}` : ""}`);
      setUsers(result.users);
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function setStatus(user, accountStatus) {
    setBusyId(user._id);
    setNotice(null);
    try {
      await authRequest(`/admin/users/${user._id}/status`, {
        method: "PATCH",
        body: { accountStatus },
      });
      setNotice({
        kind: "success",
        text:
          accountStatus === "suspended"
            ? `${user.fullName} is suspended and can no longer sign in.`
            : `${user.fullName} can sign in again.`,
      });
      await load();
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setBusyId("");
    }
  }

  const update = (name) => (event) =>
    setFilters((current) => ({ ...current, [name]: event.target.value }));

  const rows = (users || []).map((user) => {
    const locked = user.role === "admin" || user._id === currentUserId;
    const suspended = user.accountStatus === "suspended";
    return (
      <tr key={user._id}>
        <td>
          <PersonCell user={user} />
        </td>
        <td>{user.email}</td>
        <td>
          <span className="cw-badge cw-badge--role">{ROLE_LABELS[user.role] || user.role}</span>
          {user.role === "referrer" && (
            <div className="cw-muted">{user.company?.name || ""}</div>
          )}
        </td>
        <td>{formatDate(user.createdAt)}</td>
        <td>
          <span className={`cw-badge cw-badge--${suspended ? "suspended" : "active"}`}>
            {suspended ? "Suspended" : "Active"}
          </span>
        </td>
        <td>
          {locked ? (
            <span className="cw-muted">—</span>
          ) : (
            <button
              className={`cw-button${suspended ? "" : " cw-button--danger"}`}
              type="button"
              disabled={busyId === user._id}
              onClick={() => setStatus(user, suspended ? "active" : "suspended")}
            >
              {suspended ? "Restore" : "Suspend"}
            </button>
          )}
        </td>
      </tr>
    );
  });

  return (
    <section className="cw-card" aria-label="Users">
      <h2>Users</h2>
      <p className="cw-card-intro">
        Suspended users cannot sign in, and anyone already signed in is logged out on
        their next action.
      </p>
      <div className="cw-toolbar">
        <input
          className="text-input cw-grow"
          placeholder="Search by name, username or email"
          aria-label="Search users"
          maxLength={100}
          value={filters.search}
          onChange={update("search")}
        />
        <select className="text-input" aria-label="Role" value={filters.role} onChange={update("role")}>
          <option value="">All roles</option>
          <option value="job_seeker">Job seekers</option>
          <option value="referrer">Referrers</option>
          <option value="admin">Admins</option>
        </select>
        <select className="text-input" aria-label="Status" value={filters.status} onChange={update("status")}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      <Notice notice={notice} />
      {users && (
        <Table
          columns={["User", "Email", "Role", "Joined", "Status", "Actions"]}
          rows={rows}
          empty="No users match."
        />
      )}
    </section>
  );
}

export default function AdminPage() {
  const user = useSessionUser();
  const [tab, setTab] = useState("referrers");
  const [pendingCount, setPendingCount] = useState(0);

  if (!user) return null;

  if (user.role !== "admin") {
    return (
      <PageShell user={user} title="Admin panel">
        <div className="cw-notice cw-notice--rejected">
          This page is for admins only. <a href="/dashboard">Back to your dashboard</a>
        </div>
      </PageShell>
    );
  }

  const tabs = [
    ["referrers", "Referrer approvals"],
    ["companies", "Companies"],
    ["users", "Users"],
  ];

  return (
    <PageShell
      user={user}
      title="Admin panel"
      description="Approve referrers, manage the company list and suspend accounts."
    >
      <div className="cw-tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`cw-tab${tab === key ? " cw-tab--active" : ""}`}
            onClick={() => setTab(key)}
          >
            {label}
            {key === "referrers" && pendingCount > 0 && (
              <span className="cw-count">{pendingCount}</span>
            )}
          </button>
        ))}
      </div>
      {tab === "referrers" && <ReferrersTab onPendingCount={setPendingCount} />}
      {tab === "companies" && <CompaniesTab />}
      {tab === "users" && <UsersTab currentUserId={user._id} />}
    </PageShell>
  );
}
