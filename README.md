# VouchWay

AI-powered referrals for tech job seekers and verified employees in Bangladesh.

## Requirements

- Node.js 22.12+
- npm 10+

## Getting started

Install dependencies from the repository root:

```bash
npm install
```

Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to your
MongoDB Atlas connection string. The backend waits for a successful database
connection before it starts listening. The frontend uses the same-origin
`/api` path by default, which Vite proxies to the backend; deployments can
override this with `VITE_API_BASE_URL`.

Run the frontend and backend together:

```bash
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:5000

To run either application separately, use `npm run dev:client` or
`npm run dev:server`. Create a production frontend build with `npm run build`.

## Health check

The backend exposes `GET /api/health` and `GET /api/health/db`:

```bash
curl http://localhost:5000/api/health
curl http://localhost:5000/api/health/db
```

The API health response is:

```json
{
  "status": "ok",
  "message": "VouchWay API is running"
}
```

The database health endpoint returns `{"status":"ok","database":"connected"}`
when connected, or HTTP 503 when the database is disconnected.

## Resume Workspace

Resume Workspace is available to signed-in `job_seeker` accounts at
`http://localhost:5173/dashboard/resumes`. Sign in first at `/login`; the
workspace uses the existing session token and API client. Resumes are stored in
MongoDB and are always scoped to the authenticated owner.
Use **Download PDF** on a resume card to generate and download the latest saved
version. Save editor changes before downloading to include them in the PDF.

All resume endpoints require an `Authorization: Bearer <token>` header and the
`job_seeker` role:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/resumes` | Create a resume; request body requires `title`. |
| `GET` | `/api/resumes` | List the signed-in user's resumes, most recently updated first. |
| `GET` | `/api/resumes/:id` | Get one resume owned by the signed-in user. |
| `GET` | `/api/resumes/:id/pdf` | Generate and download an A4 PDF for an owned resume. |
| `PATCH` | `/api/resumes/:id` | Partially update allowed resume fields or sections. |
| `DELETE` | `/api/resumes/:id` | Delete one resume owned by the signed-in user. |

Editable sections are `personalInfo`, `summary`, `education`,
`workExperience`, `projects`, `skills` (`languages`, `frameworks`, and `tools`),
and `achievements`. Repeatable sections are sent as arrays; updating an array
replaces that section's entries. Unsupported fields are rejected, including
protected fields such as `owner`.

The PDF is generated on demand from the saved resume; no PDF file is stored.
Puppeteer downloads a compatible Chrome for Testing during `npm install`.
Linux deployments must provide Chrome's runtime shared libraries and fonts and
should run the service as a non-root user with Chrome sandbox support. If the
managed browser download is disabled, set `PUPPETEER_EXECUTABLE_PATH` to an
installed compatible Chrome/Chromium executable.

## AI Fit Check

Signed-in job seekers can open AI Fit Check at `/dashboard/fit-check` to analyze
an owned Resume Workspace resume against a job description. The backend calls
the Google Gemini API; set `GEMINI_API_KEY` and `GEMINI_MODEL` in
`server/.env`. Gemini credentials are never sent to the frontend.

Reports are private to their owner by default. Fit Check reuses a completed
report only when both the selected resume's analysis content and the job
description match. Each Fit Check or Resume Coach Gemini request counts toward
a limit of 10 per user per Asia/Dhaka calendar day. From a completed private
report, owners can request up to 10 evidence-bound Resume Coach suggestions,
accept or reject them individually, preview the accepted changes, and save
them as a new Resume Workspace version. The original resume is never changed;
the backend rejects suggestions if the source resume changed since analysis.
Coach suggestions are private and are excluded from shared reports. The new
version can be edited, downloaded as a PDF, or selected for another Fit Check.

Owners can also create or revoke a secure, read-only share link; shared
responses omit the resume, job description, Coach suggestions, and account
information.

## Project structure

```text
client/                 React, Vite, and Tailwind CSS frontend
  src/
    App.jsx
    ResumeWorkspace.jsx
    ResumeWorkspace.css
    api.js
    main.jsx
    index.css
server/                 Express API
  src/
    config/
      db.js
    controllers/
      resume.controller.js
    models/
      Resume.js
    services/
      resumePdf.service.js
    templates/
      resume/
        professional.template.js
    middleware/
    routes/
      resume.routes.js
    app.js
    server.js
```

The resume API reuses the existing authentication and role authorization
middleware. Real-time features are not configured.
