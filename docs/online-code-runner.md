# Online Code Runner (Member 5, Module 2)

Job seekers solve Coding Problem Bank problems in the browser, in the same editor VS Code
uses (Monaco). **Run** tries the code on the examples, **Submit** grades it on every hidden
test. Code never runs on our server: it runs in isolated sandboxes on
[OnlineCompiler.io](https://onlinecompiler.io).

## What it does

| Who | Can |
| --- | --- |
| Job seeker | Open **Solve** on any problem; write C++, Java, Python or JavaScript (each starts from a template that reads standard input); **Run** on the examples or on their own input; **Submit** to all hidden tests; see past submissions with their code |
| The problem's author (verified referrer) | **Test your solution**: run their own code on the examples and every hidden test with full details. Passing everything gives the problem a **Tested by author** badge (until the next edit) |
| Other referrers, admins | Read problems only |

- **Run** shows, for each example: the input, the expected output, your output, any error
  output, the verdict, time and memory. With the **Custom input** tab open, Run uses your own input.
- **Submit** shows each hidden test's verdict (Passed, Wrong Answer, Time Limit Exceeded,
  Memory Limit Exceeded, Runtime Error, or Compilation Error) with its time and memory.
  "Accepted" only if every test passes.
- **Never shown for hidden tests:** the input, the expected output, and what the program
  printed (otherwise `print(input())` would leak the tests). A compilation error message is shown,
  since compiling happens before any input is read.
- **Limits:** the problem's time limit (1–5 s) per test, 256 MB memory, code up to 64 KB.
- **Daily limits per person** (reset at midnight, Bangladesh time):
  - 50 Runs;
  - 20 Submits;
  - 20 author tests.

  Attempts that fail because of the service (down, busy, internal error) are not counted.
- **One run at a time per person**, so a double click can't run or count twice.
- **The same code can't be submitted twice** (like Codeforces): if you already submitted exactly
  this code, in this language, to this version of the problem, Submit is refused with the
  earlier result. It isn't run and doesn't use one of your 20. Any change to the code, or an edit
  to the problem (new tests), allows it again. Different people may of course submit the same code.
- **Submissions are saved** with the code, the result of every test and the problem
  **version** they were graded against. Only their owner can see them. They stay viewable
  if the problem is later edited or deleted.
- **Tie-ins with the Problem Bank:**
  - ✓ solved markers, and a **Solved** view in the sidebar;
  - "My submissions";
  - on the problem page: submissions, acceptance rate and how many people solved it;
  - the **Tested by author** badge.
- **Drafts:** the code is kept in the browser per problem and language, so refreshing or
  switching languages doesn't lose it.
- **Shortcuts:** <kbd>Ctrl</kbd>+<kbd>Enter</kbd> runs, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> submits.
- **Errors underlined in the editor:** after a run, a compilation error, syntax error or runtime
  error (on an example or custom input) is underlined at its line and column, with the message on
  hover. A **Line N** button jumps to it. The messages of g++, javac, Python and Node.js are read
  in `errorMarkers.js`. The editor doesn't check code while you type, because that would need a
  language server per language on the server.

## Setup

1. Sign up at onlinecompiler.io (free plan: 100,000 test runs a month, no card) and copy your API key.
2. In `server/.env`:
   ```text
   ONLINECOMPILER_API_KEY=your-key
   ```
3. Restart `npm run dev`. Without the key, the solve page says the runner isn't set up,
   and nothing is counted.

## Try it

1. `npm run seed:problems -- referrer@example.com` (an approved referrer) for 8 demo problems.
2. Sign in as a job seeker, open **Coding Problem Bank** → a problem → **Solve**.
3. Write a solution, press **Run**, then **Submit**.
4. Sign in as the referrer, open one of their problems → **Test your solution**.

## Design decisions

- **OnlineCompiler.io instead of Judge0.** Judge0's hosted API no longer has a free plan,
  and self-hosting it doesn't work on Windows. OnlineCompiler.io works the same way
  (sandboxed execution with per-test verdicts, time and memory), with a free plan.
  All calls to it are in **one file**, `judge.service.js`, so switching services means rewriting that file only.
- **Output is compared** ignoring trailing spaces on each line and blank lines at the end.
- **The limits are one database operation** (a conditional `$inc` on today's counter), so
  they hold even when several requests arrive at once.
- **The key and the hidden tests stay on the server.** The browser never calls the service directly.
- **The editor is bundled** (not loaded from a CDN) and only when a solve or submission page opens.

## API

All endpoints need `Authorization: Bearer <token>`.

| Method | Endpoint | Who | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/code-runner/meta` | Signed in | Languages, limits, today's usage, whether the key is set |
| `POST` | `/api/code-runner/problems/:id/run` | Job seeker, author | `{ language, code, customInput? }`: run on the examples (or the custom input) |
| `POST` | `/api/code-runner/problems/:id/submit` | Job seeker | `{ language, code }`: grade on every hidden test, save the submission |
| `POST` | `/api/code-runner/problems/:id/author-test` | The problem's author | `{ language, code }`: run on every test with full details; passing marks it tested |
| `GET` | `/api/code-runner/problems/:id/stats` | Signed in | Submissions, acceptance rate, solvers, your attempts |
| `GET` | `/api/code-runner/submissions?problem=&page=` | Job seeker | Your submissions (without code) |
| `GET` | `/api/code-runner/submissions/:id` | Job seeker | One of your submissions, with code and every test |

`language` is `cpp`, `java`, `python` or `javascript`.

Errors:
- `400` invalid code or language;
- `403` wrong role;
- `404` problem not found;
- `409` a run is already going, or this exact code was already submitted (`duplicateOf` = that submission's id);
- `429` the daily limit is reached, or the service is busy (`limitReached: true` for the daily limit);
- `503` the service isn't set up or is unavailable.

## Files

```text
server/src/features/code-runner/
  constants.js            languages (compiler ids), limits, verdicts
  judge.service.js        the only file that talks to OnlineCompiler.io
  usage.js                daily limits and one-run-at-a-time
  validation.js           checks { language, code, customInput }
  models/CodeSubmission.js  a graded submission (no hidden inputs or outputs)
  models/CodeRunUsage.js  today's counters per user
  runner.controller.js
  runner.routes.js        mounted at /api/code-runner
client/src/features/code-runner/
  SolvePage.jsx           problem | editor, Run / Submit, results, this problem's submissions
  SubmissionsPage.jsx     /problems/submissions
  SubmissionPage.jsx      /problems/submissions/:id
  ui.jsx                  verdict badges, the editor component, output boxes
  monaco.js               bundles the editor with the four languages
  errorMarkers.js         finds the line/column an error message points to; editor underlines
  templates.js  api.js  code-runner.css
```

The pages live under `/problems/...` and are routed by the Problem Bank's `CodingApp.jsx`, so
there is no new line in `main.jsx`.

Shared files touched:
- one `require` and one `router.use` in `server/src/routes/api.routes.js`;
- `ONLINECOMPILER_API_KEY` in `server/.env.example`;
- `@monaco-editor/react` and `monaco-editor` in `client/package.json` (and `package-lock.json`).
