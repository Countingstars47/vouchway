import { useEffect, useState, useCallback } from "react";
import { apiRequest, ApiError, TOKEN_KEY } from "./api.js";
import ResumeWorkspace from "./ResumeWorkspace.jsx";
import CompanySelect from "./common/CompanySelect.jsx";
import { AccountLinks, DashboardNotice } from "./common/AccountLinks.jsx";
import CodingDashboardCard from "./features/coding/DashboardCard.jsx";
import ReferralDashboardCard from "./features/referrals/DashboardCard.jsx";
import JobBoard from "./JobBoard";
import RemoteJobBoard from "./features/remoteJobs/RemoteJobBoard.jsx";
import JobAlerts from "./features/jobAlerts/JobAlerts.jsx";
import SalaryInsights from "./features/salaryInsights/SalaryInsights.jsx";
import VouchDashboardCard from "./showcase/DashboardCard.jsx";
import FitCheckPage from "./features/fit-check/FitCheckPage.jsx";
import MockInterviewDashboardCard from "./features/mock-interviews/DashboardCard.jsx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9_]+$/;

function isValidPassword(password) {
  return (
    [...password].length >= 8 &&
    new TextEncoder().encode(password).length <= 72 &&
    /\p{L}/u.test(password) &&
    /\p{N}/u.test(password)
  );
}

function isLinkedInProfile(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      ["linkedin.com", "www.linkedin.com"].includes(url.hostname) &&
      /^\/(?:in|pub)\/[^/]+(?:\/|$)/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function Brand({ className = "", href = "/" }) {
  return (
    <a className={`brand ${className}`} href={href} aria-label="VouchWay home">
      <span className="brand-symbol" aria-hidden="true">
        V
      </span>
      <span>
        VouchWay<span className="brand-period">.</span>
      </span>
    </a>
  );
}

function AuthShell({ eyebrow, title, description, children }) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <aside className="auth-visual">
          <div
            className="visual-orbit visual-orbit--large"
            aria-hidden="true"
          />
          <div
            className="visual-orbit visual-orbit--small"
            aria-hidden="true"
          />
          <Brand className="brand--light" />
          <div className="auth-visual-copy">
            <p className="visual-kicker">CAREER CONNECTIONS, REIMAGINED</p>
            <h2>Make your next move with people in your corner.</h2>
            <p>
              A trusted path to the conversations that can shape your career.
            </p>
          </div>
          <p className="visual-caption">
            Built around people. Powered by trust.
          </p>
        </aside>

        <section className="auth-panel">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="auth-content">
            <p className="form-eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="form-description">{description}</p>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

function FormField({ id, label, error, hint, children }) {
  return (
    <div className={`form-field${error ? " form-field--invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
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

function PasswordField({
  id,
  label = "Password",
  value,
  onChange,
  error,
  autoComplete,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <FormField id={id} label={label} error={error}>
      <div className="password-input-wrap">
        <input
          id={id}
          className="text-input"
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          required
        />
        <button
          className="password-toggle"
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7" />
              <path d="M9.9 5.2A10.7 10.7 0 0112 5c5.2 0 8.5 5.2 9 6-.3.5-1.4 2.3-3.5 3.8M6.2 6.3C3.9 7.8 2.4 10.2 2 11c.5.8 3.8 6 10 6 1 0 1.9-.2 2.7-.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.3-6 10-6 10 6 10 6-3.3 6-10 6S2 12 2 12z" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
          )}
        </button>
      </div>
    </FormField>
  );
}

function FormNotice({ kind = "error", children }) {
  if (!children) return null;

  return (
    <div
      className={`form-notice form-notice--${kind}`}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const registered = new URLSearchParams(window.location.search).get(
    "registered",
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    const errors = {};
    if (!normalizedEmail) {
      errors.email = "Enter your email address.";
    } else if (
      normalizedEmail.length > 254 ||
      !EMAIL_PATTERN.test(normalizedEmail)
    ) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) errors.password = "Enter your password.";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsLoading(true);
    try {
      const loginResult = await apiRequest("/auth/login", {
        method: "POST",
        body: { email: normalizedEmail, password },
      });

      if (typeof loginResult?.token !== "string" || !loginResult.token) {
        throw new Error("The login response did not include a session token.");
      }

      window.sessionStorage.setItem(TOKEN_KEY, loginResult.token);
      let role;
      try {
        const verification = await apiRequest("/auth/me", {
          token: loginResult.token,
        });
        if (typeof verification?.user?.username !== "string") {
          throw new Error("Your account details could not be verified.");
        }
        role = verification.user.role;
      } catch (verificationError) {
        if (
          verificationError instanceof ApiError &&
          [401, 403].includes(verificationError.status)
        ) {
          window.sessionStorage.removeItem(TOKEN_KEY);
        }
        throw verificationError;
      }

      const nextJob = new URLSearchParams(window.location.search).get("job");
      const nextPage = new URLSearchParams(window.location.search).get("next");
      const destination = role === "job_seeker" && /^[a-f0-9]{24}$/i.test(nextJob || "")
        ? "/jobs?job=" + nextJob
        : role === "job_seeker" && nextPage === "job-alerts" ? "/job-alerts" : "/dashboard";
      window.location.assign(role === "admin" ? "/admin" : destination);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "We could not sign you in. Check your connection and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="MEMBER SIGN IN"
      title="Welcome back."
      description="Sign in to pick up where your next opportunity begins."
    >
      {registered === "true" && (
        <FormNotice kind="success">
          Your account is ready. Sign in to continue.
        </FormNotice>
      )}
      <FormNotice>{errorMessage}</FormNotice>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <FormField
          id="login-email"
          label="Email address"
          error={fieldErrors.email}
        >
          <input
            id="login-email"
            className="text-input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? "login-email-error" : undefined
            }
            required
          />
        </FormField>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          autoComplete="current-password"
        />

        <button className="primary-button" type="submit" disabled={isLoading}>
          {isLoading ? (
            <>
              <span className="button-spinner" aria-hidden="true" />
              Signing in
            </>
          ) : (
            "Sign in"
          )}
        </button>
      </form>

      <p className="auth-switch">
        New to VouchWay? <a href="/register">Create an account</a>
      </p>
    </AuthShell>
  );
}

function RegistrationPage() {
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    role: "job_seeker",
    companyId: "",
    jobTitle: "",
    linkedinProfile: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState("");
  const [successUsername, setSuccessUsername] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setErrorMessage("");
  }

  function validateForm() {
    const errors = {};
    const normalizedUsername = form.username.trim().toLowerCase();
    const normalizedEmail = form.email.trim().toLowerCase();

    if (!form.fullName.trim()) errors.fullName = "Enter your full name.";
    if (!normalizedUsername) {
      errors.username = "Choose a username.";
    } else if (
      normalizedUsername.length < 3 ||
      normalizedUsername.length > 30 ||
      !USERNAME_PATTERN.test(normalizedUsername)
    ) {
      errors.username = "Use 3–30 letters, numbers, or underscores.";
    }
    if (!normalizedEmail) {
      errors.email = "Enter your email address.";
    } else if (
      normalizedEmail.length > 254 ||
      !EMAIL_PATTERN.test(normalizedEmail)
    ) {
      errors.email = "Enter a valid email address.";
    }
    if (!isValidPassword(form.password)) {
      errors.password =
        "Use at least 8 characters with a letter and a number (72 bytes max).";
    }

    if (form.role === "referrer") {
      if (!/^[\da-f]{24}$/i.test(form.companyId.trim())) {
        errors.companyId = "Choose your company from the list.";
      }
      if (!form.jobTitle.trim()) errors.jobTitle = "Enter your job title.";
      if (!isLinkedInProfile(form.linkedinProfile.trim())) {
        errors.linkedinProfile = "Enter a valid LinkedIn profile URL.";
      }
    }

    return { errors, normalizedUsername, normalizedEmail };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    const { errors, normalizedUsername, normalizedEmail } = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const body = {
      fullName: form.fullName.trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      password: form.password,
      role: form.role,
    };
    if (form.role === "referrer") {
      body.companyId = form.companyId.trim();
      body.jobTitle = form.jobTitle.trim();
      body.linkedinProfile = form.linkedinProfile.trim();
    }

    setIsLoading(true);
    try {
      const result = await apiRequest("/auth/register", {
        method: "POST",
        body,
      });
      if (typeof result?.user?.username !== "string") {
        throw new Error(
          "The registration response did not include a username.",
        );
      }
      setSuccessUsername(result.user.username);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "We could not create your account. Check your connection and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="JOIN VOUCHWAY"
      title="Make the next move."
      description="Create your account and build your next opportunity on trusted connections."
    >
      {successUsername ? (
        <div className="registration-success">
          <FormNotice kind="success">
            Your account @{successUsername} is ready.
          </FormNotice>
          <a
            className="primary-button primary-button--link"
            href="/login?registered=true"
          >
            Continue to sign in
          </a>
        </div>
      ) : (
        <>
          <FormNotice>{errorMessage}</FormNotice>
          <form
            className="auth-form registration-form"
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="form-row">
              <FormField
                id="register-full-name"
                label="Full name"
                error={fieldErrors.fullName}
              >
                <input
                  id="register-full-name"
                  className="text-input"
                  value={form.fullName}
                  onChange={(event) =>
                    updateField("fullName", event.target.value)
                  }
                  autoComplete="name"
                  maxLength={120}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  aria-describedby={
                    fieldErrors.fullName
                      ? "register-full-name-error"
                      : undefined
                  }
                  required
                />
              </FormField>
              <FormField
                id="register-username"
                label="Username"
                hint="3–30 letters, numbers, or underscores"
                error={fieldErrors.username}
              >
                <input
                  id="register-username"
                  className="text-input"
                  value={form.username}
                  onChange={(event) =>
                    updateField("username", event.target.value)
                  }
                  autoComplete="username"
                  autoCapitalize="none"
                  maxLength={30}
                  aria-invalid={Boolean(fieldErrors.username)}
                  aria-describedby={
                    fieldErrors.username
                      ? "register-username-error"
                      : "register-username-hint"
                  }
                  required
                />
              </FormField>
            </div>

            <FormField
              id="register-email"
              label="Email address"
              error={fieldErrors.email}
            >
              <input
                id="register-email"
                className="text-input"
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "register-email-error" : undefined
                }
                required
              />
            </FormField>

            <div className="form-field">
              <span className="field-label">Account type</span>
              <div
                className="role-options"
                role="radiogroup"
                aria-label="Account type"
              >
                <label
                  className={`role-option${form.role === "job_seeker" ? " role-option--selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="account-type"
                    value="job_seeker"
                    checked={form.role === "job_seeker"}
                    onChange={() => updateField("role", "job_seeker")}
                  />
                  <span className="role-option-icon" aria-hidden="true">
                    S
                  </span>
                  <span>
                    <strong>Job seeker</strong>
                    <small>Find your next opportunity</small>
                  </span>
                </label>
                <label
                  className={`role-option${form.role === "referrer" ? " role-option--selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="account-type"
                    value="referrer"
                    checked={form.role === "referrer"}
                    onChange={() => updateField("role", "referrer")}
                  />
                  <span className="role-option-icon" aria-hidden="true">
                    R
                  </span>
                  <span>
                    <strong>Referrer</strong>
                    <small>Help others move forward</small>
                  </span>
                </label>
              </div>
            </div>

            {form.role === "referrer" && (
              <div className="referrer-fields">
                <FormField
                  id="register-company-id"
                  label="Company"
                  hint="Not listed? Ask an admin to add your company."
                  error={fieldErrors.companyId}
                >
                  <CompanySelect
                    id="register-company-id"
                    value={form.companyId}
                    onChange={(event) =>
                      updateField("companyId", event.target.value)
                    }
                    invalid={Boolean(fieldErrors.companyId)}
                    describedBy={
                      fieldErrors.companyId
                        ? "register-company-id-error"
                        : "register-company-id-hint"
                    }
                  />
                </FormField>
                <FormField
                  id="register-job-title"
                  label="Job title"
                  error={fieldErrors.jobTitle}
                >
                  <input
                    id="register-job-title"
                    className="text-input"
                    value={form.jobTitle}
                    onChange={(event) =>
                      updateField("jobTitle", event.target.value)
                    }
                    autoComplete="organization-title"
                    maxLength={120}
                    aria-invalid={Boolean(fieldErrors.jobTitle)}
                    aria-describedby={
                      fieldErrors.jobTitle
                        ? "register-job-title-error"
                        : undefined
                    }
                    required
                  />
                </FormField>
                <FormField
                  id="register-linkedin"
                  label="LinkedIn profile"
                  error={fieldErrors.linkedinProfile}
                >
                  <input
                    id="register-linkedin"
                    className="text-input"
                    type="url"
                    value={form.linkedinProfile}
                    onChange={(event) =>
                      updateField("linkedinProfile", event.target.value)
                    }
                    autoComplete="url"
                    placeholder="https://www.linkedin.com/in/you"
                    aria-invalid={Boolean(fieldErrors.linkedinProfile)}
                    aria-describedby={
                      fieldErrors.linkedinProfile
                        ? "register-linkedin-error"
                        : undefined
                    }
                    required
                  />
                </FormField>
              </div>
            )}

            <PasswordField
              id="register-password"
              label="Password"
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              error={fieldErrors.password}
              autoComplete="new-password"
            />
            <p className="password-hint">
              At least 8 characters, including a letter and a number.
            </p>

            <button
              className="primary-button"
              type="submit"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <span className="button-spinner" aria-hidden="true" />
                  Creating account
                </>
              ) : (
                "Create account"
              )}
            </button>
          </form>
        </>
      )}

      <p className="auth-switch">
        Already have an account? <a href="/login">Sign in</a>
      </p>
    </AuthShell>
  );
}

function DashboardPage({ showJobs = false, showRemoteJobs = false, showAlerts = false, showSalary = false }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;
    const token = window.sessionStorage.getItem(TOKEN_KEY);
    const linkedJob = new URLSearchParams(window.location.search).get("job");
    const loginPath = showJobs && /^[a-f0-9]{24}$/i.test(linkedJob || "")
      ? "/login?job=" + linkedJob : showAlerts ? "/login?next=job-alerts" : "/login";

    if (!token) {
      window.location.replace(loginPath);
      return () => {
        active = false;
      };
    }

    apiRequest("/auth/me", { token })
      .then((result) => {
        if (!active) return;
        if (typeof result?.user?.username !== "string") {
          throw new ApiError("Account details could not be verified.", 401);
        }
        if (result.user.role === "admin") {
          window.location.replace("/admin");
          return;
        }
        setUser(result.user);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          window.sessionStorage.removeItem(TOKEN_KEY);
        }
        window.location.replace(loginPath);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleLogout() {
    window.sessionStorage.removeItem(TOKEN_KEY);
    window.location.replace("/login");
  }

  const jobRequest = useCallback((path, options = {}) => apiRequest(path, { ...options, token: window.sessionStorage.getItem(TOKEN_KEY) }), []);

  if (!user) return null;
  if (showJobs) return <JobBoard user={user} request={jobRequest} onLogout={handleLogout} />;
  if (showRemoteJobs) return <RemoteJobBoard user={user} request={jobRequest} onLogout={handleLogout} />;
  if (showAlerts) return <JobAlerts user={user} request={jobRequest} onLogout={handleLogout} />;
  if (showSalary) return <SalaryInsights user={user} request={jobRequest} onLogout={handleLogout} />;

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <Brand className="dashboard-brand" href="/dashboard" />
        <div className="dashboard-account">
          <p className="dashboard-username">@{user.username}</p>
          <AccountLinks user={user} />
          <button
            className="logout-button"
            type="button"
            onClick={handleLogout}
          >
            Log out
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-heading">
          <h1>Your Workspace</h1>
          <p>Choose a workspace to get started.</p>
        </div>
        <DashboardNotice user={user} />

        <section className="dashboard-feature-grid" aria-label="Workspaces">
          {user.role === "job_seeker" && (
            <article className="dashboard-feature-card">
              <span className="dashboard-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M7.5 3.75h6.75l4.5 4.5v11.25a.75.75 0 01-.75.75h-10.5a.75.75 0 01-.75-.75V4.5a.75.75 0 01.75-.75z"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M14.25 3.75v4.5h4.5M9 12h6M9 15.5h6"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <h2>Resume Workspace</h2>
              <p>Create, manage and download professional resumes.</p>
              <a className="dashboard-feature-button" href="/dashboard/resumes">
                Open Workspace
              </a>
            </article>
          )}
          {user.role === "job_seeker" && (
            <article className="dashboard-feature-card">
              <span className="dashboard-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4.5 7.5h15v11a.75.75 0 01-.75.75H5.25a.75.75 0 01-.75-.75v-11zM9 7.5V5.25h6V7.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <h2>My project showcase</h2>
              <p>Add your projects and share a public page with recruiters.</p>
              <a className="dashboard-feature-button" href="/showcase">
                Open Showcase
              </a>
            </article>
          )}
          {["job_seeker", "referrer"].includes(user.role) && (
            <article className="dashboard-feature-card">
              <span className="dashboard-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4.5 7.5h15v11a.75.75 0 01-.75.75H5.25a.75.75 0 01-.75-.75v-11zM9 7.5V5.25h6V7.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <h2>Local Job Board</h2>
              <p>Browse local opportunities or manage your job postings.</p>
              <a className="dashboard-feature-button" href="/jobs">
                Open Job Board
              </a>
            </article>
          )}
          {user.role === "job_seeker" && <article className="dashboard-feature-card"><h2>Remote Job Search</h2><p>Discover international remote opportunities.</p><a className="dashboard-feature-button" href="/remote-jobs">Explore Remote Jobs</a></article>}
          {user.role === "job_seeker" && <><article className="dashboard-feature-card"><h2>Job Alerts</h2><p>Set weekly email alerts for matching jobs.</p><a className="dashboard-feature-button" href="/job-alerts">Manage alerts</a></article><article className="dashboard-feature-card"><h2>Salary Insights</h2><p>Compare local and remote pay in BDT.</p><a className="dashboard-feature-button" href="/salary-insights">Compare salaries</a></article></>}
          <CodingDashboardCard user={user} />
          <MockInterviewDashboardCard user={user} />
          <ReferralDashboardCard user={user} />
          <VouchDashboardCard user={user} />
        </section>
      </main>
    </div>
  );
}

function LandingPage() {
  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Brand />
        <span className="rounded-full border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-900">
          Made for Bangladesh
        </span>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-16 md:grid-cols-[1.2fr_0.8fr] md:items-center md:pt-28">
        <div>
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            Your next opportunity, within reach
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Good people open{" "}
            <span className="text-indigo-700">great doors.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            VouchWay connects tech job seekers in Bangladesh with verified
            professionals who can help them take the next step in their career.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a
              className="rounded-xl bg-indigo-700 px-5 py-3 font-medium text-white transition hover:bg-indigo-800"
              href="/register"
            >
              A better way to get referred
            </a>
            <a
              className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-medium text-slate-700 transition hover:border-indigo-200 hover:text-indigo-800"
              href="/login"
            >
              Sign in
            </a>
          </div>
        </div>

        <aside className="rounded-3xl border border-indigo-100 bg-white p-8 shadow-xl shadow-indigo-950/5">
          <div className="mb-8 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">
              THE VOUCHWAY APPROACH
            </span>
            <span aria-hidden="true" className="text-2xl text-indigo-600">
              ✳
            </span>
          </div>
          <ol className="space-y-7">
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-900">
                1
              </span>
              <div>
                <h2 className="font-semibold">Find your next move</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Discover tech opportunities that fit your ambitions.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-900">
                2
              </span>
              <div>
                <h2 className="font-semibold">Meet verified professionals</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Connect with people who know the teams and roles.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-900">
                3
              </span>
              <div>
                <h2 className="font-semibold">Move forward with confidence</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Make trusted introductions part of your job search.
                </p>
              </div>
            </li>
          </ol>
        </aside>
      </section>
    </main>
  );
}

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  if (path === "/register") return <RegistrationPage />;
  if (path === "/login") return <LoginPage />;
  if (path === "/dashboard") return <DashboardPage />;
  if (path === "/jobs") return <DashboardPage showJobs />;
  if (path === "/remote-jobs") return <DashboardPage showRemoteJobs />;
  if (path === "/job-alerts") return <DashboardPage showAlerts />;
  if (path === "/salary-insights") return <DashboardPage showSalary />;
  if (path === "/dashboard/resumes" || path.startsWith("/dashboard/resumes/")) {
    return <ResumeWorkspace />;
  }
  if (path === "/dashboard/fit-check" || path.startsWith("/fit-check/shared/")) {
    return <FitCheckPage />;
  }
  if (path === "/") return <LandingPage />;
  return <LoginPage />;
}

export default App;
