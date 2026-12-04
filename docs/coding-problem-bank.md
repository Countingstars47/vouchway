# Coding Problem Bank (Member 5, Module 1)

Verified referrers share interview-style coding problems, tagged with their company.
Job seekers browse, search, filter and bookmark them. The problems are the base for
the Online Code Runner (Module 2), which grades solutions against each problem's hidden tests.

## What it does

| Who | Can |
| --- | --- |
| Verified referrer | Add a problem (title, Markdown statement, difficulty, 1–5 topics, time limit 1–5 s, 1–2 sample tests, 1–10 hidden tests). Edit or delete their own problems. See their own hidden tests. |
| Job seeker | Browse, search by title, filter by difficulty, topic and company, sort, and save (bookmark) problems. |
| Pending referrer / admin | Browse only. |

Every problem shows the company and the verified referrer who posted it.

## Design decisions

- **Hidden tests cannot leak.** They are stored in their own collection
  (`ProblemTestSet`), which no job-seeker route reads. The API only attaches them for
  the problem's author. Lists and problem pages only ever contain the sample tests.
- **Versions.** Each edit increases `version`, and the hidden test set is saved with the
  same version. The Code Runner will record which version a submission was graded
  against, so an edit never changes old results.
- **Soft delete.** A deleted problem disappears for everyone, and its bookmarks are removed,
  but the record stays for submissions that point to it later.
- **Readable, stable links.** `/problems/longest-unique-substring`. The link does not change
  when the title is edited, and same titles get `-2`, `-3`.
- **Fixed topic list.** Topics come from one list (`constants.js`) so filters stay meaningful.
- **Safe statements.** Markdown is rendered by a small renderer that escapes all HTML first.
- **Filters in the address bar.** A filtered list can be refreshed, shared or returned to.
- **Server-side rules.** Limits, ownership, approval (`requireApprovedReferrer`) and an
  active company are all checked on the server, not just in the page.

## Try it

1. Make sure you have an **approved** referrer account (approve it in the admin panel).
2. Optional: add the 8 demo problems for that referrer:

   ```bash
   npm run seed:problems -- referrer@example.com
   ```

3. `npm run dev`, sign in, and open **Coding Problem Bank** on the dashboard
   (or go to `/problems`).

## API

All endpoints need `Authorization: Bearer <token>`.

| Method | Endpoint | Who | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/problems/meta` | Signed in | Topics, difficulties, sort options and limits |
| `GET` | `/api/problems/facets` | Signed in | Counts for the filter sidebar (per difficulty, topic and company; saved / mine) |
| `GET` | `/api/problems?search=&difficulty=Easy,Medium&topic=&company=&sort=&page=&limit=` | Signed in | Browse; `saved=true` (job seekers) or `mine=true` (referrers) |
| `GET` | `/api/problems/:slug` | Signed in | One problem (hidden tests only for its author) |
| `POST` | `/api/problems` | Approved referrer | Add a problem |
| `PUT` | `/api/problems/:id` | Author | Edit (send the full problem) |
| `DELETE` | `/api/problems/:id` | Author | Delete |
| `POST` | `/api/problems/:id/bookmark` | Job seeker | Save |
| `DELETE` | `/api/problems/:id/bookmark` | Job seeker | Remove from saved |

Sorts: `newest`, `oldest`, `easiest`, `hardest`, `saved` (most saved).

Problem body:

```json
{
  "title": "Longest Unique Substring",
  "description": "Markdown statement…",
  "difficulty": "Medium",
  "topics": ["Strings", "Sliding Window"],
  "timeLimit": 2,
  "samples": [{ "input": "abcabcbb", "output": "3", "explanation": "abc has length 3." }],
  "hiddenTests": [{ "input": "bbbbb", "output": "1" }]
}
```

## Files

```text
server/src/features/coding/
  constants.js            topics, difficulties, limits, sorts
  validation.js           checks a problem form; makes link slugs
  models/Problem.js       the problem (no hidden tests)
  models/ProblemTestSet.js  hidden tests, one set per problem
  models/ProblemBookmark.js
  problem.controller.js
  problem.routes.js       mounted at /api/problems
  seed.js, demoProblems.js  npm run seed:problems
client/src/features/coding/
  CodingApp.jsx           /problems pages
  BrowsePage.jsx          filter sidebar with counts, problem list
  ProblemPage.jsx         one problem (+ hidden tests for its author)
  EditorPage.jsx          form with a live preview and a checklist
  ProblemView.jsx         how a problem looks; shared by the page and the preview
  DashboardCard.jsx  ui.jsx  api.js  markdown.js  coding.css
```

Shared files touched: one line each in `server/src/routes/api.routes.js`,
`client/src/main.jsx` and `client/src/App.jsx` (the dashboard card), and the
`seed:problems` script in both `package.json` files.
