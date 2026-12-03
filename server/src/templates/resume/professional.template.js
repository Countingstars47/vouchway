function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatDateRange(startDate, endDate, isCurrent = false) {
  const start = formatDate(startDate);
  const end = isCurrent ? "Present" : formatDate(endDate);
  if (start && end) return `${escapeHtml(start)} – ${escapeHtml(end)}`;
  return escapeHtml(start || end);
}

function renderContact(personalInfo = {}) {
  const contactDetails = [
    personalInfo.email,
    personalInfo.phone,
    personalInfo.location,
    personalInfo.linkedin,
    personalInfo.portfolio,
    personalInfo.github,
  ].filter(hasText);

  if (contactDetails.length === 0) return "";
  return `<div class="contact-details">${contactDetails
    .map((detail) => `<span>${escapeHtml(detail)}</span>`)
    .join('<span class="contact-divider" aria-hidden="true">·</span>')}</div>`;
}

function renderWorkExperience(entries = []) {
  const populated = entries.filter((entry) =>
    [
      entry.jobTitle,
      entry.company,
      entry.employmentType,
      entry.location,
      entry.startDate,
      entry.endDate,
      entry.responsibilities,
      entry.description,
    ].some((value) => hasText(value) || value instanceof Date),
  );
  if (populated.length === 0) return "";

  return `<section class="resume-section">
    <h2>Work Experience</h2>
    ${populated
      .map((entry) => {
        const role = [entry.jobTitle, entry.company].filter(hasText).map(escapeHtml).join(" · ");
        const meta = [
          formatDateRange(entry.startDate, entry.endDate, entry.currentlyWorking),
          entry.location,
          entry.employmentType,
        ].filter(Boolean);
        const description = [entry.responsibilities, entry.description]
          .filter(hasText)
          .map((text) => `<p class="entry-description">${escapeHtml(text)}</p>`)
          .join("");
        return `<article class="resume-entry">
          ${role ? `<h3>${role}</h3>` : ""}
          ${meta.length ? `<p class="entry-meta">${meta.map(escapeHtml).join(" · ")}</p>` : ""}
          ${description}
        </article>`;
      })
      .join("")}
  </section>`;
}

function renderEducation(entries = []) {
  const populated = entries.filter((entry) =>
    [
      entry.institution,
      entry.degree,
      entry.fieldOfStudy,
      entry.startDate,
      entry.endDate,
      entry.description,
    ].some((value) => hasText(value) || value instanceof Date),
  );
  if (populated.length === 0) return "";

  return `<section class="resume-section">
    <h2>Education</h2>
    ${populated
      .map((entry) => {
        const heading = [entry.degree, entry.fieldOfStudy]
          .filter(hasText)
          .map(escapeHtml)
          .join(" in ");
        const dateRange = formatDateRange(
          entry.startDate,
          entry.endDate,
          entry.currentlyStudying,
        );
        return `<article class="resume-entry">
          ${heading ? `<h3>${heading}</h3>` : ""}
          ${hasText(entry.institution) ? `<p class="entry-meta">${escapeHtml(entry.institution)}</p>` : ""}
          ${dateRange ? `<p class="entry-meta">${dateRange}</p>` : ""}
          ${hasText(entry.description) ? `<p class="entry-description">${escapeHtml(entry.description)}</p>` : ""}
        </article>`;
      })
      .join("")}
  </section>`;
}

function renderProjects(entries = []) {
  const populated = entries.filter((entry) =>
    [
      entry.name,
      entry.description,
      entry.projectUrl,
      entry.githubUrl,
      entry.startDate,
      entry.endDate,
      ...(Array.isArray(entry.technologies) ? entry.technologies : []),
    ].some((value) => hasText(value) || value instanceof Date),
  );
  if (populated.length === 0) return "";

  return `<section class="resume-section">
    <h2>Projects</h2>
    ${populated
      .map((entry) => {
        const meta = [
          formatDateRange(entry.startDate, entry.endDate),
          Array.isArray(entry.technologies) && entry.technologies.length
            ? `Technologies: ${entry.technologies.filter(hasText).join(", ")}`
            : "",
        ].filter(Boolean);
        const links = [entry.projectUrl, entry.githubUrl]
          .filter(hasText)
          .map(escapeHtml);
        return `<article class="resume-entry">
          ${hasText(entry.name) ? `<h3>${escapeHtml(entry.name)}</h3>` : ""}
          ${meta.length ? `<p class="entry-meta">${meta.map(escapeHtml).join(" · ")}</p>` : ""}
          ${hasText(entry.description) ? `<p class="entry-description">${escapeHtml(entry.description)}</p>` : ""}
          ${links.length ? `<p class="entry-meta">${links.join(" · ")}</p>` : ""}
        </article>`;
      })
      .join("")}
  </section>`;
}

function renderSkills(skills = {}) {
  const groups = [
    ["Languages", skills.languages],
    ["Frameworks", skills.frameworks],
    ["Tools", skills.tools],
  ]
    .map(([label, values]) => [
      label,
      Array.isArray(values) ? values.filter(hasText) : [],
    ])
    .filter(([, values]) => values.length > 0);

  if (groups.length === 0) return "";
  return `<section class="resume-section">
    <h2>Skills</h2>
    <div class="skills-list">
      ${groups
        .map(
          ([label, values]) =>
            `<p><strong>${label}:</strong> ${values.map(escapeHtml).join(", ")}</p>`,
        )
        .join("")}
    </div>
  </section>`;
}

function renderAchievements(entries = []) {
  const populated = entries.filter((entry) =>
    [entry.title, entry.issuer, entry.date, entry.description, entry.credentialUrl]
      .some((value) => hasText(value) || value instanceof Date),
  );
  if (populated.length === 0) return "";

  return `<section class="resume-section">
    <h2>Achievements</h2>
    ${populated
      .map((entry) => {
        const meta = [entry.issuer, formatDate(entry.date)].filter(Boolean);
        const extra = [
          entry.description,
          entry.credentialUrl,
        ].filter(hasText);
        return `<article class="resume-entry">
          ${hasText(entry.title) ? `<h3>${escapeHtml(entry.title)}</h3>` : ""}
          ${meta.length ? `<p class="entry-meta">${meta.map(escapeHtml).join(" · ")}</p>` : ""}
          ${extra
            .map((value) => `<p class="entry-description">${escapeHtml(value)}</p>`)
            .join("")}
        </article>`;
      })
      .join("")}
  </section>`;
}

function createProfessionalResumeHtml(resume) {
  const personalInfo = resume.personalInfo || {};
  const fullName = hasText(personalInfo.fullName)
    ? personalInfo.fullName
    : resume.title || "Resume";
  const summary = hasText(resume.summary)
    ? `<section class="resume-section">
        <h2>Professional Summary</h2>
        <p class="summary">${escapeHtml(resume.summary)}</p>
      </section>`
    : "";
  const sections = [
    summary,
    renderWorkExperience(resume.workExperience),
    renderEducation(resume.education),
    renderProjects(resume.projects),
    renderSkills(resume.skills),
    renderAchievements(resume.achievements),
  ]
    .filter(Boolean)
    .join("");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(fullName)} — Resume</title>
    <style>
      @page {
        size: A4;
        margin: 17mm 17mm 19mm;
      }

      * { box-sizing: border-box; }

      html, body {
        margin: 0;
        color: #202033;
        background: #fff;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 10pt;
        line-height: 1.48;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .resume-header {
        padding-bottom: 15px;
        border-bottom: 2px solid #38356f;
      }

      h1 {
        margin: 0 0 6px;
        color: #202033;
        font-size: 24pt;
        font-weight: 700;
        letter-spacing: -0.035em;
        line-height: 1.14;
      }

      .contact-details {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 8px;
        color: #555568;
        font-size: 9pt;
      }

      .contact-divider { color: #8a88a9; }

      .resume-section {
        margin-top: 16px;
      }

      .resume-section h2 {
        margin: 0 0 8px;
        padding-bottom: 4px;
        border-bottom: 1px solid #d9d8e6;
        color: #38356f;
        font-size: 11pt;
        font-weight: 700;
        letter-spacing: 0.045em;
        text-transform: uppercase;
        break-after: avoid-page;
        page-break-after: avoid;
      }

      .resume-entry {
        margin: 0 0 11px;
        break-inside: avoid-page;
        page-break-inside: avoid;
      }

      .resume-entry h3 {
        margin: 0 0 2px;
        color: #25253b;
        font-size: 10pt;
        font-weight: 700;
        break-after: avoid-page;
        page-break-after: avoid;
      }

      .entry-meta {
        margin: 0 0 4px;
        color: #5e5e70;
        font-size: 9pt;
      }

      .entry-description {
        margin: 4px 0 0;
        color: #373748;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .summary {
        margin: 0;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .skills-list p {
        margin: 0 0 4px;
        overflow-wrap: anywhere;
      }

      @media print {
        body { print-color-adjust: exact; }
        a { color: inherit; text-decoration: none; }
      }
    </style>
  </head>
  <body>
    <main>
      <header class="resume-header">
        <h1>${escapeHtml(fullName)}</h1>
        ${renderContact(personalInfo)}
      </header>
      ${sections}
    </main>
  </body>
</html>`;
}

module.exports = { createProfessionalResumeHtml };
