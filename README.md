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

Copy `server/.env.example` to `server/.env` if you want to customize the backend
port or frontend origin. The defaults work for local development. The client
environment example is reserved for future API integration.

Run the frontend and backend together:

```bash
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:5000

To run either application separately, use `npm run dev:client` or
`npm run dev:server`. Create a production frontend build with `npm run build`.

## Health check

The backend exposes `GET /api/health`:

```bash
curl http://localhost:5000/api/health
```

Expected response:

```json
{
  "status": "ok",
  "message": "VouchWay API is running"
}
```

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
    controllers/
    middleware/
    routes/
    app.js
    server.js
```

MongoDB, authentication, and real-time features are not configured in this
starter.
