# Referral Request Builder and Referrer Inbox (Member 4)

Instead of sending a long random message, a job seeker sends one short, complete
referral request to a verified employee. The builder walks them through it in five
steps and shows a live preview of exactly what the referrer will receive. The referrer
reads it in their **Referral inbox** and accepts it (both people then see each other's email
and phone) or declines it with a quick reason. Unanswered requests expire after 7 days, and a
declined or expired request can be sent to another referrer at the same company.

## What it does

| Step | The seeker… |
| --- | --- |
| 1. Referrer | Picks a company, then one of its **verified** referrers (name, job title and team are shown). Companies without verified referrers can't be picked. Referrers who have had their monthly number of requests are hidden until next month. |
| 2. The job | Adds the job title, the job description and (optionally) the job link. |
| 3. About you | Uploads a resume PDF (up to 2 MB) or reuses an earlier upload, adds one project link and the earliest date they can join. |
| 4. Two answers | Answers "Why this job?" and "One achievement that fits this job", up to 100 words each, with live word counters. |
| 5. Review & send | Sees the full request, a checklist of anything missing (each item jumps to its step), and sends it. |

- **Drafts.** Moving between steps saves the draft automatically; "Save draft" saves on demand.
  Drafts can be incomplete and can be deleted.
- **Copy for a similar job.** Any request can be copied to a new draft. A referrer who can no
  longer be asked (for example, no longer verified) is left out of the copy.
- **Email.** When a request is sent, the referrer gets an email through the Gmail API with the job,
  the start date, the project link, the two answers and a link to VouchWay.
- **Resume storage.** PDFs are stored on Cloudinary, which also makes a preview image of the
  first page.
- **Anti-spam limits** (checked on the server when sending):
  - at most **5** requests waiting for an answer at the same time;
  - only **1** waiting request per company (also enforced by a unique database index).
- Only job seekers can use the builder. Referrers' emails are never sent to the browser.

### Referrer Inbox (Module 2)

| Who | Can |
| --- | --- |
| Verified referrer | See every request sent to them in one inbox, **newest first**: tabs Waiting / Accepted / Declined / Expired / All with counts, a **search by job title**, and a **resume preview** on each row. Open one and **Accept** (optional note) or **Decline** with a quick reason (Not hiring for this job, Not my team, The job is already filled, Needs more experience for this job, Profile doesn't match the job, or Other with a written reason) and an optional note. Set their **monthly limit** (1–20, 5 by default). |
| Job seeker | Sees the answer on the request: accepted or declined, the date, the reason and note, or that it expired. After a decline or expiry: **Send it to another referrer** at the same company. |
| Pending referrer, admin | No inbox. |

- **Monthly limit.** Each request counts toward its referrer's month (Asia/Dhaka) when it is sent.
  Once a referrer has received their limit, they are hidden from the builder's referrer list and
  sending to them is refused until next month. The count is one counter per referrer per month,
  raised with a conditional update, so two seekers sending at the same moment can't go past it.
  Raising the limit shows the referrer again straight away.
- **Contact details.** On **Accept**, the referrer sees the seeker's email and phone number (if
  added in their profile) and the seeker sees the referrer's. They are never sent to the browser
  for a waiting, declined or expired request.
- **Expiry.** A request not answered within **7 days** is marked **Expired** (`expiredAt` is the
  sent date + 7 days). It is checked whenever the inbox or the seeker's requests are read or a
  request is answered, so no background job is needed. An expired request can't be answered and
  no longer counts as waiting.
- **Send to another referrer.** After a decline or expiry, the seeker picks another verified
  referrer at the same company. A new request with the same content is sent (it links back with
  `resentFrom`). Referrers who already had this request (along the whole chain) or who are full
  this month aren't offered. The usual limits apply; if anything blocks it, nothing is left behind.
- A request can be answered only once, and only by the referrer it was sent to. The status
  check is part of the database update, so two clicks or two tabs can't answer it twice.
- Drafts never appear in the inbox.
- The referrer opens the resume through the request (`/inbox/:id/resume`), so they can read only
  resumes attached to requests sent to them.
- The seeker gets an email either way, with the reason and note (logged when Gmail isn't set up).
  The referrer's new-request email asks for an answer within 7 days and links to the inbox.
- The referrer's dashboard card shows how many requests are waiting for their answer.

### Without Cloudinary or Gmail keys

The feature still works in development:

- the PDF is stored in MongoDB instead (no preview image, the page shows a PDF icon);
- the email is written to the server log instead of being sent.

Adding the keys to `server/.env` switches the real services on; no code changes are needed.

## Design decisions

- **The preview is the request.** The builder's preview, the review step and the sent-request
  page all use the same component (`PacketPreview`), so the seeker sees exactly what the
  referrer gets.
- **Sent requests are frozen.** Only drafts can be edited or deleted. To ask again, copy it.
- **One status field.** A request goes `draft` → `sent` → `accepted`, `declined` or `expired`.
  The seeker's limits count only `sent`, so an answered or expired request frees a slot automatically.
- **Lazy expiry.** Expiry is applied when requests are read, with the same "only if still `sent`"
  check as answering, so a request can't be both answered and expired.
- **No new npm packages.** Cloudinary and Gmail are called through their REST APIs with
  `fetch`, so `package-lock.json` does not change.
- **PDF checks on the server.** The upload must start with `%PDF-` and be 2 MB or smaller;
  bigger uploads are stopped before they reach the controller.
- **Dates are in Bangladesh time.** "Earliest start date" can't be in the past, judged by
  today's date in Asia/Dhaka.

## Try it

1. You need **verified referrers**: register a referrer account (with a company, job title
   and team) and approve it in the admin panel. Do this for two companies to try the limits.
2. `npm run dev`, sign in as a **job seeker**, and open **Referral requests** on the dashboard
   (or go to `/referrals`).
3. Click **New request** and go through the five steps. Send it.
4. Copy it for a similar job and try sending it to the same company: it is blocked
   (1 waiting request per company). Switch to another company and it can be sent.
5. Sign in as the referrer you sent it to. The dashboard's **Referral inbox** card shows
   1 waiting. Search, filter, set your monthly limit, open the request and accept or decline it.
6. Sign in as the seeker again: the request shows the answer (and the referrer's contact
   details if accepted). After a decline, send it to another referrer at the same company.
7. Expiry: in MongoDB, set a waiting request's `sentAt` to 8 days ago and reload the inbox.

## API

All endpoints need `Authorization: Bearer <token>`. The builder endpoints are for **job
seekers**, the inbox endpoints for **verified referrers**; others get 403.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/referrals/companies` | Active companies with their number of verified referrers taking requests (`referrerCount`, `busyReferrerCount`), plus `limits` |
| `GET` | `/api/referrals/companies/:id/referrers` | Verified referrers of a company taking requests this month (`fullName`, `jobTitle`, `team`), plus `busyReferrerIds` |
| `POST` | `/api/referrals/resumes` | Upload a resume. Body: the PDF itself, `Content-Type: application/pdf`, optional `X-File-Name` header |
| `GET` | `/api/referrals/resumes` | Your 10 most recent uploads |
| `GET` | `/api/referrals/resumes/:id/file` | Open your resume (redirects to Cloudinary, or returns the PDF) |
| `GET` | `/api/referrals?status=draft\|sent` | Your requests and `limits: { waiting, maxWaiting, drafts }` |
| `GET` | `/api/referrals/:id` | One of your requests |
| `POST` | `/api/referrals` | Create a draft (any fields may be empty) |
| `PUT` | `/api/referrals/:id` | Edit a draft (send only the fields that change; `""` or `null` clears one) |
| `DELETE` | `/api/referrals/:id` | Delete a draft |
| `POST` | `/api/referrals/:id/copy` | Copy a request into a new draft |
| `POST` | `/api/referrals/:id/send` | Send a complete draft (checks the limits, emails the referrer) |
| `GET` | `/api/referrals/:id/resend-options` | After a decline or expiry: referrers at the same company it can go to |
| `POST` | `/api/referrals/:id/resend` | Send it to one of them as a new request. Body: `{ "referrer": "<id>" }` |

Inbox (verified referrers):

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/referrals/inbox?status=sent\|accepted\|declined\|expired\|all&q=title` | Requests sent to you, newest first, with `counts` per status and `month: { limit, received, full }` |
| `GET` | `/api/referrals/inbox/settings` | Your monthly limit and this month's count |
| `PUT` | `/api/referrals/inbox/settings` | Change it. Body: `{ "monthlyLimit": 1-20 }` |
| `GET` | `/api/referrals/inbox/:id` | One request sent to you (with the seeker's name, headline and city; email and phone once accepted) |
| `GET` | `/api/referrals/inbox/:id/resume` | The resume attached to it |
| `POST` | `/api/referrals/inbox/:id/accept` | Accept. Body: `{ "message": "optional note" }` |
| `POST` | `/api/referrals/inbox/:id/decline` | Decline. Body: `{ "reason": "not_hiring\|not_my_team\|role_filled\|needs_experience\|profile_mismatch\|other", "message": "optional note" }` ("other" needs a note of 10+ characters; notes up to 300) |

The seeker's list also takes `status=answered` (accepted, declined and expired).

Request body (all fields optional for a draft, all but `jobLink` required to send):

```json
{
  "company": "<company id>",
  "referrer": "<referrer user id>",
  "jobTitle": "Junior Backend Engineer",
  "jobDescription": "Build payment APIs in Node.js…",
  "jobLink": "https://kaz.com.bd/careers/backend",
  "resume": "<id from POST /api/referrals/resumes>",
  "projectLink": "https://github.com/you/project",
  "earliestStartDate": "2027-01-15",
  "whyThisJob": "Up to 100 words",
  "achievement": "Up to 100 words"
}
```

Errors: `400` invalid or missing fields (`missing` lists what is left when sending),
`409` limits reached (`referrerFull: true` when the referrer is full this month), or the request
was already sent, already answered or expired, `413` PDF over 2 MB,
`502` Cloudinary rejected the upload.

## Settings (`server/.env`, all optional)

```text
CLOUDINARY_CLOUD_NAME=   CLOUDINARY_API_KEY=   CLOUDINARY_API_SECRET=
GMAIL_CLIENT_ID=   GMAIL_CLIENT_SECRET=   GMAIL_REFRESH_TOKEN=   GMAIL_SENDER=
```

## Files

```text
server/src/features/referrals/
  constants.js              limits from Assignment 1, statuses, decline reasons, 7-day expiry
  validation.js             field checks, word counts, "what's missing"
  models/ReferralRequest.js the request (draft / sent / … for Module 2)
  models/ReferralResume.js  an uploaded PDF (Cloudinary link or stored bytes)
  models/ReferrerSettings.js      a referrer's monthly limit
  models/ReferrerMonthlyCount.js  requests received per referrer per month
  lifecycle.js              expiry, the monthly counter
  storage.js                Cloudinary upload + first-page preview
  email.js                  Gmail API email (logs instead when not set up)
  referral.controller.js    the builder (job seekers), send to another referrer
  inbox.controller.js       the inbox: list, search, settings, open, accept, decline (verified referrers)
  referral.routes.js        mounted at /api/referrals (inbox under /api/referrals/inbox)
client/src/features/referrals/
  ReferralsApp.jsx          /referrals pages for seekers, /referrals/inbox pages for referrers
  RequestsPage.jsx          list, tabs, "x of 5 waiting"
  BuilderPage.jsx           the five-step builder with live preview
  RequestPage.jsx           a sent request, the answer, contacts, "send to another referrer"
  InboxPage.jsx             /referrals/inbox: requests sent to you, search, monthly limit
  InboxRequestPage.jsx      one request, with Accept / Decline (reasons)
  ui.jsx                    PacketPreview, resume thumbnail, chips, helpers
  api.js  referrals.css
  DashboardCard.jsx         "Referral requests" for seekers, "Referral inbox" for verified referrers
```

Shared files touched: one import and one line each in `server/src/routes/api.routes.js`,
`client/src/main.jsx` and `client/src/App.jsx` (the dashboard card), and the optional
keys added to `server/.env.example`.
