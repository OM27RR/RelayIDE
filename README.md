# DevSync — Real-Time Collaborative Cloud IDE

A browser-based collaborative development environment supporting multi-file editing, live cursor tracking, multi-language code execution, execution history, and an integrated terminal.

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Monaco Editor, xterm.js, Zustand
- **Real-Time Collaboration:** Yjs (`yjs`, `y-websocket`, `y-monaco`)
- **Backend:** Node.js, TypeScript, Fastify, WebSockets (`ws`)
- **Database:** MongoDB Atlas (Mongoose)
- **Authentication:** JWT (HTTP-only cookies) + Argon2id (`argon2`)
- **Execution & Terminal:** Isolated sandbox runner (Docker when available, with restricted local fallback)

## Project Structure

```text
├── client/   # React + Vite + Monaco + xterm.js frontend
├── server/   # Fastify REST API + Yjs WebSocket + Execution & Terminal server
└── shared/   # Shared TypeScript interfaces across client & server
```

## Prerequisites

- **Node.js** v18+ (tested with v26.7.0)
- **MongoDB Atlas** connection string (`MONGODB_URI`)
- **Docker** *(optional, recommended for isolated container execution)*

## Local Setup

1. Copy the environment template and fill in your values:
   ```bash
   cp .env.example .env
   ```
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Run development servers:
   ```bash
   npm run dev
   ```

## Live Deployment & Collaboration (Render + Vercel + UptimeRobot)

- **Frontend (Vercel):** `https://innodevproject.vercel.app` (configured via `vercel.json`, with `VITE_WS_URL` and `VITE_API_URL`)
- **Backend (Render):** `https://innodev-project.onrender.com` (configured via `render.yaml`, serving Fastify REST API + Yjs `/ws/*` WebSocket upgrades on a single `PORT`)
- **Keep-Alive (UptimeRobot):** Ping `https://innodev-project.onrender.com/api/health` every 5 minutes to prevent Render free-tier cold starts.
- **Collaborating Across Devices:** Share `https://innodevproject.vercel.app/?user=<YourName>` (or click your avatar in the top bar) so each teammate gets a distinct live cursor and color.