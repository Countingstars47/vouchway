import { useState } from "react";
import { referralApi } from "./api.js";

// Limits from Assignment 1 (the server checks them too).
export const LIMITS = {
  maxWaiting: 5,
  answerWords: 100,
  resumeBytes: 2 * 1024 * 1024,
  jobTitleMax: 120,
  jobDescriptionMax: 5000,
  responseMax: 300,
  otherReasonMin: 10,
};

export const EXPIRY_DAYS = 7;

// Module 3. Same keys and words as the server's constants.js.
export const ACCEPTED_STATUSES = ["accepted", "referred", "not_referred"];
export const REFERRAL_METHODS = [
  ["company_portal", "Company referral website"],
  ["cv_to_hr", "Sent CV to HR"],
  ["hiring_manager", "Sent to the hiring manager"],
];
export const NOT_REFERRED_REASONS = [
  ["needs_skill", "Needs more experience with a key skill for this job"],
  ["needs_experience", "Needs more work experience"],
  ["resume", "Resume needs work for this job"],
  ["job_filled", "The job is already filled"],
  ["hiring_paused", "Hiring for this job is paused"],
  ["requirement", "Doesn't meet a requirement of the job"],
  ["other", "Other"],
];
export const RESULTS = [
  ["interviewing", "Interviewing"],
  ["offer", "Offer"],
  ["hired", "Hired"],
  ["not_selected", "Not selected"],
];

// Same keys and words as the server's DECLINE_REASONS.
export const DECLINE_REASONS = [
  ["not_hiring", "Not hiring for this job"],
  ["not_my_team", "Not my team"],
  ["role_filled", "The job is already filled"],
  ["needs_experience", "Needs more experience for this job"],
  ["profile_mismatch", "Profile doesn't match the job"],
  ["other", "Other"],
];

export function countWords(text) {
  const trimmed = String(text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function todayInDhaka() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

export function formatDate(value, withYear = true) {
  if (!value) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
}

export function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(Math.ceil((bytes / 1024 / 1024) * 100) / 100).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

const PATHS = {
  plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  send: "M4 12l16-8-6 16-2.5-6.5L4 12z",
  copy: "M9 9h10v10H9zM5 15V5h10",
  trash: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12",
  edit: "M4 20h4L19 9l-4-4L4 16v4z",
  file: "M7 3h7l5 5v13H7zM14 3v5h5",
  upload: "M12 16V5M7 10l5-5 5 5M5 19h14",
  link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
  calendar: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4",
  shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 12l2 2 4-4",
  clock: "M12 7v5l3 2M12 21a9 9 0 110-18 9 9 0 010 18z",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  building: "M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18",
  alert: "M12 8v5M12 16.5v.5M10.3 4.3L2.6 18a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 4.3a2 2 0 00-3.4 0z",
  search: "M11 18a7 7 0 110-14 7 7 0 010 14zM20 20l-4-4",
  phone: "M6 3h4l2 5-2.5 1.5a11 11 0 005 5L16 12l5 2v4a2 2 0 01-2 2A16 16 0 014 5a2 2 0 012-2z",
  hourglass: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
};

export function Icon({ name, className = "rr-icon" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const STATUS = {
  draft: { label: "Draft", tone: "draft" },
  sent: { label: "Waiting for answer", tone: "waiting" },
  accepted: { label: "Accepted", tone: "good" },
  declined: { label: "Declined", tone: "bad" },
  expired: { label: "Expired", tone: "muted" },
  referred: { label: "Referred", tone: "referred" },
  not_referred: { label: "Not referred", tone: "bad" },
  // the seeker's results after being referred
  interviewing: { label: "Interviewing", tone: "waiting" },
  offer: { label: "Offer", tone: "good" },
  hired: { label: "Hired", tone: "referred" },
  not_selected: { label: "Not selected", tone: "muted" },
};

// `forReferrer` words a waiting (or accepted, not yet decided) request from the referrer's side.
export function StatusChip({ status, forReferrer = false }) {
  const info = STATUS[status] || STATUS.draft;
  const label =
    forReferrer && status === "sent" ? "Needs your answer" : forReferrer && status === "accepted" ? "Accepted · record outcome" : info.label;
  return <span className={`rr-chip rr-chip--${info.tone}`}>{label}</span>;
}

export function daysAgo(value) {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 864e5);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

// When a waiting request expires, e.g. "in 3 days" or "today".
export function expiresIn(value) {
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 864e5);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

// The referrer's answer (or the expiry), shown to both sides.
export function AnswerNote({ request, viewer }) {
  const forReferrer = viewer === "referrer";
  if (request.status === "expired") {
    return (
      <div className="rr-answer rr-answer--muted" role="status">
        <span className="rr-answer-icon">
          <Icon name="hourglass" />
        </span>
        <div>
          <strong>
            Expired
            {request.expiredAt && <span className="rr-answer-date"> · {formatDate(request.expiredAt)}</span>}
          </strong>
          <p>
            {forReferrer
              ? `It wasn’t answered within ${EXPIRY_DAYS} days, so it can no longer be answered.`
              : `${request.referrer?.fullName || "The referrer"} didn’t answer within ${EXPIRY_DAYS} days. You can send it to another referrer at ${request.company?.name || "the company"}.`}
          </p>
        </div>
      </div>
    );
  }
  const accepted = ACCEPTED_STATUSES.includes(request.status);
  if (!accepted && request.status !== "declined") return null;
  const who = forReferrer ? "You" : request.referrer?.fullName || "The referrer";
  return (
    <div className={`rr-answer rr-answer--${accepted ? "good" : "bad"}`} role="status">
      <span className="rr-answer-icon">
        <Icon name={accepted ? "check" : "alert"} />
      </span>
      <div>
        <strong>
          {who} {accepted ? "accepted" : "declined"} this request
          {request.answeredAt && <span className="rr-answer-date"> · {formatDate(request.answeredAt)}</span>}
        </strong>
        {!accepted && request.declineReasonLabel && (
          <p>
            <span className="rr-answer-label">Reason:</span> {request.declineReasonLabel}
          </p>
        )}
        {request.responseMessage ? (
          <p className="rr-pre">
            <span className="rr-answer-label">Note:</span> {request.responseMessage}
          </p>
        ) : (
          request.status === "accepted" && !forReferrer && <p>They’ll record here whether they referred you.</p>
        )}
        {accepted && <ContactCard person={forReferrer ? request.seeker : request.referrer} />}
      </div>
    </div>
  );
}

// Email and phone, shared with each other once a request is accepted.
export function ContactCard({ person }) {
  const contact = person?.contact;
  if (!contact) return null;
  return (
    <div className="rr-contact" aria-label={`Contact details of ${person.fullName}`}>
      <span className="rr-answer-label">Contact {person.fullName.split(" ")[0]}:</span>
      <a href={`mailto:${contact.email}`}>
        <Icon name="mail" className="rr-icon rr-icon--tiny" /> {contact.email}
      </a>
      {contact.phone ? (
        <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
          <Icon name="phone" className="rr-icon rr-icon--tiny" /> {contact.phone}
        </a>
      ) : (
        <span className="rr-muted">No phone number added</span>
      )}
    </div>
  );
}

export function Notice({ tone = "error", children, onClose }) {
  if (!children) return null;
  return (
    <div className={`rr-notice rr-notice--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={tone === "error" ? "alert" : "check"} className="rr-icon rr-icon--small" />
      <span>{children}</span>
      {onClose && (
        <button type="button" className="rr-notice-close" onClick={onClose} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}

export function Avatar({ name, size = "" }) {
  return (
    <span className={`rr-avatar ${size ? `rr-avatar--${size}` : ""}`} aria-hidden="true">
      {initials(name) || "?"}
    </span>
  );
}

// The resume as a small page: Cloudinary's first-page image, or a PDF sheet.
export function ResumeThumb({ resume, large = false, filePath }) {
  const [broken, setBroken] = useState(false);
  const [error, setError] = useState("");
  if (!resume) return null;

  const open = () => referralApi.openResume(resume, filePath).catch((reason) => setError(reason.message));
  return (
    <div className={`rr-resume ${large ? "rr-resume--large" : ""}`}>
      <button type="button" className="rr-resume-page" onClick={open} title="Open the PDF">
        {resume.previewUrl && !broken ? (
          <img src={resume.previewUrl} alt={`First page of ${resume.originalName}`} onError={() => setBroken(true)} />
        ) : (
          <span className="rr-resume-sheet" aria-hidden="true">
            <span className="rr-resume-tag">PDF</span>
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </button>
      <div className="rr-resume-meta">
        <strong title={resume.originalName}>{resume.originalName}</strong>
        <span>{formatBytes(resume.bytes)}</span>
        <button type="button" className="rr-text-button" onClick={open}>
          Open PDF <Icon name="external" className="rr-icon rr-icon--tiny" />
        </button>
        {error && <span className="rr-field-error">{error}</span>}
      </div>
    </div>
  );
}

function host(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Placeholder({ children }) {
  return <span className="rr-packet-empty">{children}</span>;
}

// What the referrer will receive. Used live in the builder and on the request page.
// `resumePath` is set in the referrer's inbox, where the resume is opened through the request.
export function PacketPreview({ request, seekerName, compact = false, resumePath }) {
  const about = request.seeker ? [request.seeker.headline, request.seeker.city].filter(Boolean).join(" · ") : "";
  const { company, referrer, resume } = request;
  return (
    <article className={`rr-packet ${compact ? "rr-packet--compact" : ""}`} aria-label="Referral request preview">
      <header className="rr-packet-to">
        <span className="rr-packet-label">To</span>
        {referrer ? (
          <div className="rr-packet-person">
            <Avatar name={referrer.fullName} size="small" />
            <div>
              <strong>
                {referrer.fullName}
                <Icon name="shield" className="rr-icon rr-icon--tiny rr-verified" />
              </strong>
              <span>
                {[referrer.jobTitle, referrer.team && `${referrer.team} team`].filter(Boolean).join(" · ")}
                {company ? ` · ${company.name}` : ""}
              </span>
            </div>
          </div>
        ) : (
          <Placeholder>{company ? `A verified referrer at ${company.name}` : "Choose a company and referrer"}</Placeholder>
        )}
      </header>

      <section className="rr-packet-job">
        <span className="rr-packet-label">Referral for</span>
        <h3>{request.jobTitle || <Placeholder>Job title</Placeholder>}</h3>
        {request.jobLink && (
          <a href={request.jobLink} target="_blank" rel="noreferrer noopener" className="rr-packet-link">
            <Icon name="link" className="rr-icon rr-icon--tiny" /> {host(request.jobLink)}
          </a>
        )}
        {request.jobDescription ? (
          <p className={compact ? "rr-clamp" : "rr-pre"}>{request.jobDescription}</p>
        ) : (
          <p>
            <Placeholder>Job description</Placeholder>
          </p>
        )}
      </section>

      <section className="rr-packet-from">
        <span className="rr-packet-label">From {seekerName}</span>
        {about && <p className="rr-packet-about">{about}</p>}
        <div className="rr-packet-facts">
          {resume ? <ResumeThumb resume={resume} filePath={resumePath} /> : <Placeholder>Resume PDF</Placeholder>}
          <dl>
            <div>
              <dt>
                <Icon name="link" className="rr-icon rr-icon--tiny" /> Project
              </dt>
              <dd>
                {request.projectLink ? (
                  <a href={request.projectLink} target="_blank" rel="noreferrer noopener">
                    {host(request.projectLink)}
                  </a>
                ) : (
                  <Placeholder>Project link</Placeholder>
                )}
              </dd>
            </div>
            <div>
              <dt>
                <Icon name="calendar" className="rr-icon rr-icon--tiny" /> Can join from
              </dt>
              <dd>{request.earliestStartDate ? formatDate(request.earliestStartDate) : <Placeholder>Start date</Placeholder>}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="rr-packet-answers">
        {[
          ["Why this job?", request.whyThisJob],
          ["One achievement that fits this job", request.achievement],
        ].map(([question, answer]) => (
          <div key={question} className="rr-packet-answer">
            <h4>{question}</h4>
            {answer ? <p className={compact ? "rr-clamp" : "rr-pre"}>{answer}</p> : <Placeholder>Up to 100 words</Placeholder>}
          </div>
        ))}
      </section>
    </article>
  );
}

// "2 of 5 waiting" as five slots.
export function WaitingMeter({ waiting, maxWaiting = LIMITS.maxWaiting }) {
  return (
    <div className="rr-meter" aria-label={`${waiting} of ${maxWaiting} requests waiting for an answer`}>
      <div className="rr-meter-slots" aria-hidden="true">
        {Array.from({ length: maxWaiting }, (_, index) => (
          <span key={index} className={index < waiting ? "is-used" : ""} />
        ))}
      </div>
      <p>
        <strong>
          {waiting} of {maxWaiting}
        </strong>{" "}
        waiting for an answer
      </p>
    </div>
  );
}

// Module 3: what the referrer did after accepting, shown to both sides.
export function DecisionNote({ request, viewer }) {
  const { decision } = request;
  if (!decision) return null;
  const referred = decision.outcome === "referred";
  const forReferrer = viewer === "referrer";
  const name = forReferrer ? request.seeker?.fullName?.split(" ")[0] || "them" : "you";
  const who = forReferrer ? "You" : request.referrer?.fullName || "The referrer";
  return (
    <div className={`rr-answer rr-answer--${referred ? "referred" : "bad"}`} role="status">
      <span className="rr-answer-icon">
        <Icon name={referred ? "send" : "alert"} />
      </span>
      <div>
        <strong>
          {who} {referred ? `referred ${name}` : `didn’t refer ${name}`}
          <span className="rr-answer-date"> · {formatDate(decision.decidedAt)}</span>
        </strong>
        {referred ? (
          <p>
            <span className="rr-answer-label">How:</span> {decision.methodLabel}
            {decision.referralId && (
              <>
                {" · "}
                <span className="rr-answer-label">Referral ID:</span> <span className="rr-mono">{decision.referralId}</span>
              </>
            )}
          </p>
        ) : (
          <p>
            <span className="rr-answer-label">Reason:</span> {decision.reasonLabel}
          </p>
        )}
        {decision.note && (
          <p className="rr-pre">
            <span className="rr-answer-label">{referred ? "Note" : "Feedback"}:</span> {decision.note}
          </p>
        )}
      </div>
    </div>
  );
}

// The seeker's updates after being referred, oldest first.
export function ResultHistory({ history }) {
  if (!history?.length) return null;
  return (
    <ol className="rr-history" aria-label="Result updates">
      {history.map((entry, index) => (
        <li key={`${entry.result}-${index}`}>
          <StatusChip status={entry.result} />
          <span>{formatDate(entry.at)}</span>
        </li>
      ))}
    </ol>
  );
}

// "42%" or "–" when there is nothing to divide by.
export const formatRate = (value) => (value === null || value === undefined ? "–" : `${Math.round(value)}%`);
