# Live Mock Interview Room, Scorecards & Coding Progress (Member 5, Module 3)

A verified referrer (an employee) runs a live coding interview with a job seeker on a
Coding Problem Bank problem: a shared code editor, a chat, a timer, Run, and usually a
Google Meet or Zoom call. Afterwards the referrer fills in a scorecard, and the seeker sees
it, along with their coding progress and a weekly leaderboard.

## What it does

| Who | Can |
| --- | --- |
| Verified referrer | **New mock interview**: choose a job seeker (search by name or username, or **Invite to a mock interview** from an accepted referral request), a problem (marked if the seeker already solved it), a date, a start time, a length (30, 45 or 60 min) and an optional call link. Cancel before the start. Join the room, **End interview** early. Fill in the **scorecard** within 7 days |
| Job seeker | See invitations on **Mock interviews** (and by email); **Accept** or **Decline** with a message; cancel an accepted one before the start; join the room; see the final code, the chat and the scorecard; **Send a referral request** from a "Yes" scorecard; **Your coding progress** (`/progress`) |
| Anyone signed in | The weekly leaderboard |

### Before the interview
- The seeker sees only the problem's **difficulty** until the room opens, like a real interview.
- An invitation not accepted by the start time **expires**. Either person can **cancel** before
  the start, with an optional message; the other person gets an email.
- Two interviews can't overlap for the same referrer or the same seeker.
- The start must be at least 5 minutes ahead (so the seeker can answer) and within 60 days.

### The room (`/mock-interviews/:id/room`)
- Opens **5 minutes before the start**, closes at the end time (or when the referrer ends it).
- **Shared editor** (Monaco, as in the Code Runner): whoever is typing sends the code a moment
  after each key press and it appears for the other person right away. **One person types at
  a time**; the seeker starts, and either person can **Take over typing** with one click.
  The person typing picks the language (C++, Java, Python, JavaScript).
- **Run** on the examples or on your own input; both people see who ran it and the output.
  The room has its **own allowance: 30 runs per interview**, shared, so it never uses the
  seeker's 50 daily runs (and a seeker who practised all day can still run code).
- **Chat** (up to 500 characters a message), saved with the interview.
- **Timer** from the server's clock, so a wrong computer clock doesn't matter.
- **Join the call** button when the referrer added a Meet/Zoom link (the room has no audio).
- **Nothing lost on a refresh or a dropped connection**: the code is saved every 3 seconds and
  when people leave; rejoining loads the latest code, language and chat.
- When the room closes, the interview is **Completed** if both people joined, otherwise
  **Missed** (no scorecard). The final code and the chat stay on the interview page for both.

### Scorecard
- Within **7 days** after a completed interview: marks from **1 (Poor) to 5 (Excellent)** for
  problem solving, code quality and communication; a **note on what to improve** (required);
  and **"Would you refer this person?"** (Yes / Not yet). Sent once; the seeker gets an email.
- The **score** is the average of the three marks (one decimal).
- On a **Yes**, the seeker gets a **Send a referral request** button that opens the Referral
  Request Builder with that referrer already chosen.

### Coding Progress (`/progress`, job seekers)
- **Solved at each difficulty**, out of the problems in the bank ("Easy: 4 of 12"). A problem
  counts as solved after one accepted submission.
- **Acceptance rate** = accepted submissions ÷ all submissions ("–" before the first one).
- **Daily streak**: days in a row (Bangladesh time) with at least one accepted submission. A day
  with nothing *yet* doesn't break it; it resets only after a whole day with none. Also the longest streak.
- **Mock interview scores** over time (a chart of each scorecard's average).
- **Weekly leaderboard**: the 10 job seekers who solved the most **new** problems (never solved
  before) this week; ties go to whoever got there first. The week starts **Saturday 00:00,
  Bangladesh time**. Last week's top 10 is shown too, and your own place.

## How it works

- **Statuses:** `invited → accepted → completed | missed`, `invited → declined | expired`,
  `invited/accepted → cancelled`. Every change is an update that also checks the current
  status, so two clicks (or both people) can't both win.
- **No background job:** expiring invitations and closing finished interviews happen whenever
  interviews are read (`settle()` in `lifecycle.js`), and by the room's own timer while it's open.
- **Live connection:** Socket.io on the same server (`/socket.io`, namespace `/mock-interviews`),
  signed in with the same JWT as the API. The server keeps one in-memory copy of each open room
  (VouchWay runs as a single process) and saves it to MongoDB every 3 seconds.
- **Runs** reuse the Code Runner's `judge.service.js` (OnlineCompiler.io). The room's run counter
  is taken with a conditional update (`runsUsed < 30`) and given back if the service fails.
- **Progress** is computed from Code Runner submissions and scorecards; nothing extra is stored.

## API

All need `Authorization: Bearer <token>`.

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/mock-interviews` | your interviews (both roles) |
| GET | `/api/mock-interviews/:id` | one; includes the final code and chat once it's over |
| POST | `/api/mock-interviews` `{ seeker, problem, startsAt, durationMinutes, callLink?, referralRequest? }` | verified referrer |
| GET | `/api/mock-interviews/seekers?q=` and `/seekers/:id` | verified referrer |
| GET | `/api/mock-interviews/problems?search=&seeker=` | verified referrer |
| POST | `/api/mock-interviews/:id/accept` · `/decline { message? }` | job seeker |
| POST | `/api/mock-interviews/:id/cancel { message? }` | either, before the start |
| POST | `/api/mock-interviews/:id/scorecard { problemSolving, codeQuality, communication, note, wouldRefer }` | verified referrer |
| GET | `/api/progress` | job seeker |
| GET | `/api/progress/leaderboard` | anyone signed in |

Room events (Socket.io, namespace `/mock-interviews`, `auth: { token }`):
`join { interviewId }` → the room's state · `edit { language, code }` (only the person typing) ·
`take-control` · `chat { text }` · `run { customInput? }` · `end` (referrer). The server sends
`edit`, `control`, `presence`, `chat`, `run-start`, `run-result`, `run-error` and `ended`.

## Try it

1. `npm install` (adds `socket.io` and `socket.io-client`), then `npm run dev`.
2. Sign in as a verified referrer → dashboard → **Mock interviews** → **New mock interview**.
   Pick a job seeker, a problem, a time a few minutes ahead (at least 5), and a Meet link.
3. In another browser (or a private window), sign in as that job seeker → **Accept**.
4. From 5 minutes before the start, both click **Join the room**. Type in one window and watch the
   other; take over typing; chat; Run on the examples and on your own input; refresh one window.
5. As the referrer, **End interview**, then fill in the scorecard. As the seeker, open the
   interview to see it, and **Your coding progress** from the Mock interviews page.

## Files

```
server/src/features/mock-interviews/
  constants.js              lengths, limits, statuses, mark words
  models/MockInterview.js   the interview, the room (code, language, who types, runs), chat, scorecard
  lifecycle.js              room opening time, expire / close (settle), dates for emails
  interview.controller.js   invitations, lists, accept / decline / cancel, scorecard
  room.socket.js            the live room (Socket.io)
  mockInterview.routes.js   /api/mock-interviews
server/src/features/progress/
  progress.controller.js    solved, acceptance rate, streaks, scores, leaderboard
  progress.routes.js        /api/progress
client/src/features/mock-interviews/
  MockInterviewsApp.jsx     the pages and their paths
  ListPage.jsx              invitations, coming up, scorecards to fill in, past
  NewInterviewPage.jsx      set one up
  InterviewPage.jsx         one interview: answer, cancel, join, final code and chat, scorecard
  RoomPage.jsx, useRoom.js  the live room and its connection
  ScorecardForm.jsx         the referrer's scorecard
  ProgressPage.jsx          coding progress and the leaderboard
  DashboardCard.jsx, ui.jsx, useClock.js, api.js, mock-interviews.css
```

Shared lines (1–3 each): `server/src/routes/api.routes.js`, `server/src/server.js` (start/stop
the live rooms), `client/src/main.jsx`, `client/src/App.jsx` (dashboard card),
`client/vite.config.js` (`/socket.io` proxy), `server/package.json`, `client/package.json`.
Links from other features: Referrer Inbox request page ("Invite to a mock interview") and the
Referral Request Builder (start with a referrer chosen from a scorecard).
