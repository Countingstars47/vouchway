# Common Workflows

Shared by every member: registration and login, profile management, and the admin
panel (referrer approval, company list, account suspension).

## What is included

| Workflow | What it does |
| --- | --- |
| Registration | Name, username, email, password and one role (job seeker or referrer). Referrers pick their company from a dropdown (active companies only) and add their job title and LinkedIn. New referrers start as **Pending approval**. |
| Login / logout | JWT login. Suspended accounts cannot log in, and an open session is blocked on its next request. |
| Profile | `/dashboard/profile`: view your account, edit name, headline, city and phone (referrers also job title, team and LinkedIn), and change your password. Username, email, role and company cannot be changed here. |
| Admin panel | `/admin` (admins only): approve or reject referrers, add, rename and deactivate companies, search users and suspend or restore them. |
| Verified badge | Approved referrers see a **✓ Verified** badge; pending and rejected referrers see a notice on the dashboard. |

## Setup (once)

1. In `server/.env`, add the first admin's details (see `server/.env.example`):

   ```
   ADMIN_EMAIL=admin@vouchway.local
   ADMIN_PASSWORD=choose-a-password-123
   ADMIN_USERNAME=admin
   ADMIN_FULL_NAME=VouchWay Admin
   ```

2. From the repository root, run:

   ```bash
   npm run seed
   ```

   This adds a starter list of Bangladeshi tech companies and creates the admin
   account. It is safe to run again: existing companies and the admin are left as
   they are.

3. Start the app (`npm run dev`) and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

## API

All responses are JSON with a `message` on errors. "Signed in" means the header
`Authorization: Bearer <token>` from `POST /api/auth/login`.

| Method | Endpoint | Who | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/companies` | Anyone | Active companies for the registration dropdown |
| `GET` | `/api/users/me` | Signed in | Your full profile (including email and phone) |
| `PATCH` | `/api/users/me` | Signed in | Update `fullName`, `headline`, `city`, `phone`; referrers also `jobTitle`, `team`, `linkedinProfile` |
| `PATCH` | `/api/users/me/password` | Signed in | `{ currentPassword, newPassword }` |
| `GET` | `/api/admin/referrers?status=pending` | Admin | Referrers by status (`pending`, `approved`, `rejected`, or all) |
| `PATCH` | `/api/admin/referrers/:id/verification` | Admin | `{ status: "approved" \| "rejected" }` |
| `GET` | `/api/admin/companies` | Admin | All companies with referrer counts |
| `POST` | `/api/admin/companies` | Admin | `{ name }` |
| `PATCH` | `/api/admin/companies/:id` | Admin | `{ name?, isActive? }` |
| `GET` | `/api/admin/users?search=&role=&status=` | Admin | Search users |
| `PATCH` | `/api/admin/users/:id/status` | Admin | `{ accountStatus: "active" \| "suspended" }` (not for admins or yourself) |

Existing endpoints (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`) are unchanged.

## For feature owners

- Protect referrer-only routes with the existing middleware:
  `router.post("/", authenticateToken, requireApprovedReferrer, handler)`.
  Approval takes effect immediately, with no need to log in again.
- A referrer's company is `user.company` (an id into `Company`). Inactive companies
  are hidden from registration; your feature can check `isActive` if it needs to.
- The `User` and `Company` models and the auth middleware were not changed.

## Demo steps

1. Register a referrer and choose a company from the dropdown. The dashboard shows
   **Pending approval**.
2. Sign in as the admin and open **Admin panel → Referrer approvals**, then click **Approve**.
3. Sign in as the referrer again: the badge now shows **✓ Verified** and referrer
   features work.
4. In **Companies**, add a company or deactivate one, and check the registration dropdown.
5. In **Users**, suspend a job seeker; they cannot sign in until restored.
6. Open **Profile** to edit details and change the password.

## Files

```text
server/src/routes/company.routes.js      GET /api/companies
server/src/routes/profile.routes.js      /api/users/me
server/src/routes/admin.routes.js        /api/admin/*
server/src/controllers/company.controller.js
server/src/controllers/profile.controller.js
server/src/controllers/admin.controller.js
server/src/utils/commonInput.js          shared input checks
server/src/scripts/seed.js               first admin + starter companies (npm run seed)
client/src/common/                       CompanySelect, AccountLinks, ProfilePage, AdminPage, PageShell, session.js, common.css
```

Small edits to shared files: `server/src/routes/api.routes.js` (mounts the three
routers), `client/src/App.jsx` (company dropdown, dashboard links and notice),
`client/src/main.jsx` (the `/dashboard/profile` and `/admin` pages),
`package.json` / `server/package.json` (the `seed` script) and
`server/.env.example` (admin settings).
