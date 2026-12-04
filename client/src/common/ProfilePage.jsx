import { useEffect, useState } from "react";
import { ApiError } from "../api.js";
import { VerificationBadge } from "./AccountLinks.jsx";
import PageShell from "./PageShell.jsx";
import { authRequest, getToken, logout } from "./session.js";

const ROLE_LABELS = {
  job_seeker: "Job seeker",
  referrer: "Referrer",
  admin: "Admin",
};

const BASIC_FIELDS = [
  { name: "fullName", label: "Full name", maxLength: 120, autoComplete: "name" },
  { name: "headline", label: "Headline", maxLength: 200, hint: "For example: Junior React developer" },
  { name: "city", label: "City", maxLength: 100, autoComplete: "address-level2" },
  { name: "phone", label: "Phone (optional)", maxLength: 32, autoComplete: "tel", type: "tel" },
];

const REFERRER_FIELDS = [
  { name: "jobTitle", label: "Job title", maxLength: 120 },
  { name: "team", label: "Team (optional)", maxLength: 120 },
  { name: "linkedinProfile", label: "LinkedIn profile", maxLength: 2048, type: "url", hint: "https://www.linkedin.com/in/your-name" },
];

function Field({ id, label, hint, error, ...inputProps }) {
  return (
    <div className={`form-field${error ? " form-field--invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="text-input"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...inputProps}
      />
      {error ? (
        <span className="field-message" id={`${id}-error`}>
          {error}
        </span>
      ) : hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

function Notice({ kind, children }) {
  if (!children) return null;
  return (
    <div
      className={`form-notice${kind === "success" ? " form-notice--success" : ""}`}
      role={kind === "success" ? "status" : "alert"}
    >
      {children}
    </div>
  );
}

function pickForm(profile) {
  const form = {};
  for (const field of [...BASIC_FIELDS, ...REFERRER_FIELDS]) {
    form[field.name] = profile[field.name] || "";
  }
  return form;
}

function ProfileForm({ profile, onSaved }) {
  const [form, setForm] = useState(() => pickForm(profile));
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const fields =
    profile.role === "referrer" ? [...BASIC_FIELDS, ...REFERRER_FIELDS] : BASIC_FIELDS;

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);
    if (!form.fullName.trim()) {
      setNotice({ kind: "error", text: "Full name is required." });
      return;
    }
    if (profile.role === "referrer" && !form.jobTitle.trim()) {
      setNotice({ kind: "error", text: "Job title is required." });
      return;
    }

    const body = {};
    for (const field of fields) body[field.name] = form[field.name];

    setSaving(true);
    try {
      const result = await authRequest("/users/me", { method: "PATCH", body });
      onSaved(result.profile);
      setForm(pickForm(result.profile));
      setNotice({ kind: "success", text: "Your profile has been saved." });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof ApiError ? error.message : "Could not save. Check your connection.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="cw-card" aria-labelledby="profile-edit-title">
      <h2 id="profile-edit-title">Edit profile</h2>
      <p className="cw-card-intro">
        {profile.role === "referrer"
          ? "Seekers see your name, job title and team when they ask you for a referral."
          : "Keep your details up to date so referrers know who you are."}
      </p>
      <Notice kind={notice?.kind}>{notice?.text}</Notice>
      <form className="cw-form" onSubmit={handleSubmit} noValidate>
        <div className="form-row">
          {fields.map((field) => (
            <Field
              key={field.name}
              id={`profile-${field.name}`}
              label={field.label}
              hint={field.hint}
              type={field.type || "text"}
              maxLength={field.maxLength}
              autoComplete={field.autoComplete}
              value={form[field.name]}
              onChange={(event) =>
                setForm((current) => ({ ...current, [field.name]: event.target.value }))
              }
            />
          ))}
        </div>
        <div className="cw-form-actions">
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm() {
  const empty = { currentPassword: "", newPassword: "", confirmPassword: "" };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);
    if (!form.currentPassword || !form.newPassword) {
      setNotice({ kind: "error", text: "Enter your current and new password." });
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setNotice({ kind: "error", text: "The new passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      await authRequest("/users/me/password", {
        method: "PATCH",
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      setForm(empty);
      setNotice({ kind: "success", text: "Password changed. Use it next time you sign in." });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof ApiError ? error.message : "Could not change password. Check your connection.",
      });
    } finally {
      setSaving(false);
    }
  }

  const update = (name) => (event) =>
    setForm((current) => ({ ...current, [name]: event.target.value }));

  return (
    <section className="cw-card" aria-labelledby="profile-password-title">
      <h2 id="profile-password-title">Change password</h2>
      <p className="cw-card-intro">
        At least 8 characters, with a letter and a number.
      </p>
      <Notice kind={notice?.kind}>{notice?.text}</Notice>
      <form className="cw-form" onSubmit={handleSubmit} noValidate>
        <div className="form-row">
          <Field
            id="password-current"
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={update("currentPassword")}
          />
          <div />
          <Field
            id="password-new"
            label="New password"
            type="password"
            autoComplete="new-password"
            value={form.newPassword}
            onChange={update("newPassword")}
          />
          <Field
            id="password-confirm"
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={update("confirmPassword")}
          />
        </div>
        <div className="cw-form-actions">
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    authRequest("/users/me")
      .then((result) => setProfile(result.profile))
      .catch((error) => {
        if (error instanceof ApiError && error.status === 403) logout();
        setLoadError(
          error instanceof ApiError ? error.message : "Could not load your profile.",
        );
      });
  }, []);

  return (
    <PageShell
      user={profile}
      title="Your profile"
      description="View your account and update your details."
    >
      {loadError && <Notice kind="error">{loadError}</Notice>}
      {profile && (
        <>
          <section className="cw-card" aria-labelledby="profile-account-title">
            <h2 id="profile-account-title">Account</h2>
            <p className="cw-card-intro">
              {profile.role === "referrer"
                ? "Your company is set when you register. Contact an admin to change it."
                : "Your username and email are used to sign in and cannot be changed here."}
            </p>
            <dl className="cw-facts">
              <div>
                <dt>Username</dt>
                <dd>@{profile.username}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{profile.email}</dd>
              </div>
              <div>
                <dt>Account type</dt>
                <dd>{ROLE_LABELS[profile.role] || profile.role}</dd>
              </div>
              {profile.role === "referrer" && (
                <>
                  <div>
                    <dt>Company</dt>
                    <dd>{profile.company?.name || "—"}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <VerificationBadge status={profile.verificationStatus} />
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </section>
          <ProfileForm profile={profile} onSaved={setProfile} />
          <PasswordForm />
        </>
      )}
    </PageShell>
  );
}
