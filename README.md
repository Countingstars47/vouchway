# VouchWay

AI-powered referrals for tech job seekers and verified employees in Bangladesh.

## Requirements

- Node.js 20.19+ or 22.12+
- npm 10+

## Getting started

Install dependencies from the repository root:

```bash
npm install
```

Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to your
MongoDB Atlas connection string. The backend waits for a successful database
connection before it starts listening. The client environment example is
reserved for future API integration.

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

## Project structure

```text
client/                 React, Vite, and Tailwind CSS frontend
  src/
    App.jsx
    main.jsx
    index.css
server/                 Express API
  src/
    config/
      db.js
    controllers/
    middleware/
    routes/
    app.js
    server.js
```

Authentication and real-time features are not configured in this starter.
