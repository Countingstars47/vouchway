# Project Showcase (Module 1, Member 3)

A job seeker adds their projects and shares them on a **public page** (for
example `/u/lamia`) that anyone can open without logging in.

- **Owner:** Lamia Chowdhury
- **Pages:** `/showcase` (manage, login required) and `/u/<username>` (public)
- **Status:** complete for Module 1. GitHub Import (Module 2) will add projects
  with `source: "github"`; Vouches and Showcase Insights (Module 3) will extend
  the public page.

## What a user can do

| Action | Where |
|---|---|
| Add a project (title, problem it solves, what was built, technologies, solo/team, live link, code link) | `/showcase` |
| Edit or delete a project | `/showcase` |
| Reorder projects (▲ ▼ buttons) | `/showcase` |
| Publish / unpublish a project | `/showcase` |
| Hide / unhide a project | `/showcase` |
| Copy the share link | `/showcase` |
| View a seeker's public showcase | `/u/<username>` (no login) |

New projects start as **drafts**. A project appears on the public page only
when it is **published and not hidden**.

## How it works

```text
React page  ->  Express API  ->  MongoDB
/showcase       /api/projects    projects collection
/u/lamia        /api/showcase    (+ users collection for name/headline)
```

1. The user logs in and receives a JWT token (stored in `sessionStorage`).
2. The manager page sends the token as `Authorization: Bearer <token>`.
3. `authenticateToken` finds the user; `authorizeRoles("job_seeker")` allows
   only job seekers.
4. Every query includes `user: request.user._id`, so users can only read or
   change their own projects.
5. The public endpoint needs no token. It finds the active job seeker by
   `username` and returns only projects with `isPublished: true` and
   `isHidden: false`.

## API

All `/api/projects` routes require login as a **job seeker**.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/projects` | List my projects (all states) |
| POST | `/api/projects` | Create a project (starts as a draft) |
| PUT | `/api/projects/:id` | Edit my project |
| DELETE | `/api/projects/:id` | Delete my project |
| PATCH | `/api/projects/:id/visibility` | Body `{ "isPublished": true }` and/or `{ "isHidden": true }` |
| PATCH | `/api/projects/reorder` | Body `{ "ids": [ ...project ids in new order ] }` |
| GET | `/api/showcase/:username` | **Public.** Name, headline and visible projects |

Errors: `400` invalid input, `401` not logged in, `403` wrong role,
`404` project or showcase not found.

### Project fields

| Field | Rules |
|---|---|
| `title` | required, max 120 characters |
| `problem` | required, max 1000 characters |
| `built` | required, max 2000 characters |
| `technologies` | list (or comma-separated text), duplicates removed, max 20 |
| `role` | `solo` or `team` |
| `liveUrl`, `codeUrl` | optional, must start with `http://` or `https://` |
| `order` | set by the server; changed by reorder |
| `isPublished` | default `false` |
| `isHidden` | default `false` |
| `source` | `manual` (default) or `github` (Module 2) |

The public response never includes email, phone or the owner's id.

## Files

| File | Role |
|---|---|
| `server/src/models/Project.js` | Project schema |
| `server/src/controllers/project.controller.js` | Create, edit, delete, reorder, visibility, public view |
| `server/src/routes/project.routes.js` | Owner routes (`/api/projects`) |
| `server/src/routes/showcase.routes.js` | Public route (`/api/showcase`) |
| `client/src/showcase/ShowcaseManager.jsx` | Manager page (`/showcase`) |
| `client/src/showcase/PublicShowcase.jsx` | Public page (`/u/:username`) |
| `client/src/showcase/api.js` | Requests to the API |
| `client/vercel.json` | Makes `/u/...` links work after refresh on Vercel |

Routing for `/showcase` and `/u/:username` is in `client/src/main.jsx`.

## Run and try it

1. Follow the setup in the root `README.md` (`server/.env` needs `MONGODB_URI`
   and `JWT_SECRET`).
2. `npm run dev`
3. Register and log in as a **job seeker**, then open `/showcase`.
4. Add a project, click **Publish**, then open `/u/<your-username>` in a
   private window.

On macOS, port 5000 is used by AirPlay. Use `PORT=5001` in `server/.env` and
`VITE_API_BASE_URL=http://localhost:5001/api` in `client/.env`.

For a deployed site, set `VITE_API_BASE_URL` in Vercel to the backend URL.

## Demo checklist

1. Log in as a job seeker and open **My project showcase**.
2. Try saving a project with a missing title or a bad link (validation).
3. Add two projects and publish one; the other stays a draft.
4. Open the share link in a private window: only the published project shows.
5. Reorder with ▲ ▼, then refresh the public page.
6. Hide the published project: it disappears from the public page.
7. Delete a project.
