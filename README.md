# DevSync — Real-Time Collaborative Cloud IDE

DevSync is a full-stack, browser-based collaborative development environment built as a TypeScript npm-workspaces monorepo (`shared`, `server`, `client`). It combines CRDT-based multiplayer code editing, JWT/OAuth authentication with role-based access control, multi-language sandboxed execution, an integrated terminal, peer-to-peer WebRTC voice chat, and an OpenAI-powered coding assistant.

---

## Features

- **Real-Time Collaborative Editing (Yjs CRDTs)**
  - Dual-room sync architecture: `workspace:<projectSlug>` for file tree, live peer presence, and instant role updates; `file:<projectSlug>:<fileId>` for Monaco text sync with `y-indexeddb` offline persistence.
  - LF line-ending normalization across Windows/macOS/Linux and `Y.RelativePosition`-based selection preservation.
  - Color-coded remote carets, name badges, line/selection highlights, and typing indicators.
- **Authentication & Role-Based Access Control (RBAC)**
  - Email/password registration and login hashed with **Argon2id** (`argon2`), plus **GitHub OAuth** and **Google OAuth** backend flows.
  - Dual JWT delivery (`HttpOnly` cookie + `Authorization: Bearer` token) for seamless cross-origin deployments (e.g., Vercel + Render).
  - Project-level roles (`owner`, `editor`, `viewer`), email invitations with a live invite inbox popup, owner role-preview toggle, and per-file `shared` / `private` ("Only Me") visibility and member exclusions.
- **Multi-Language Code Execution (8 Languages)**
  - Supports **JavaScript (Node.js 22)**, **TypeScript**, **Python 3**, **C**, **C++**, **Java**, **Go**, and **Rust**.
  - Tiered execution pipeline:
    1. **Docker Sandbox** (`DOCKER_ENABLED=true`): Ephemeral containers with `--network=none`, `--cpus=0.5`, `--memory=256m`, `--pids-limit=64`, `--read-only`, and `--security-opt no-new-privileges`.
    2. **Judge0 API** (default when Docker is disabled): Base64-encoded submissions to `JUDGE0_API_URL` (defaults to `https://ce.judge0.com`, with optional RapidAPI/Auth-Token headers).
    3. **Fallback Chain** (when public Judge0 is unreachable without an API key): Isolated local compiler/runtime execution, plus Wandbox (`wandbox.org`) fallback for C/C++.
  - Persists execution stdout, stderr, exit codes, and durations in MongoDB (`ExecutionModel`) with a dedicated Output & Execution History panel.
- **Integrated WebSocket Terminal**
  - `xterm.js` terminal connected via `/ws/terminal`, syncing workspace files into `.workspaces/<projectId>` and running inside a `node:22-alpine` Docker container (`DOCKER_ENABLED=true`) or a host shell.
- **Real-Time Peer-to-Peer Voice Chat**
  - Mesh WebRTC audio over `/ws/voice` signaling with Web Audio API Voice Activity Detection (VAD) speaking indicators and server-verified owner mute moderation.
- **AI Coding Assistant & Inline Autocomplete**
  - OpenAI-powered sidebar assistant (`chat`, `explain`, `fix`, `refactor`, `tests`) with active file, selection, and latest execution error context, plus one-click **Apply / Replace Sel** directly into Monaco.
  - Debounced inline ghost-text completions (`POST /api/ai/complete`) across all 8 supported languages.
- **IDE Ergonomics**
  - Monaco Editor with custom syntax diagnostics, boilerplate snippet providers, Quick Open (`Ctrl+K`), and keyboard shortcuts (`Ctrl/Cmd+Enter` run, `Ctrl/Cmd+S` save, `Ctrl/Cmd+I` toggle AI).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend (`@devsync/client`)** | React 18, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Zustand 5, Monaco Editor, xterm.js, Lucide Icons |
| **Collaboration & Audio** | Yjs (`yjs`, `y-websocket`, `y-indexeddb`), WebRTC (`RTCPeerConnection`), Web Audio API |
| **Backend (`@devsync/server`)** | Node.js 22, TypeScript, Fastify 5, `ws`, Zod |
| **Auth & Security** | JWT (`jsonwebtoken`), HTTP-only cookies (`@fastify/cookie`), Argon2id (`argon2`), CORS (`@fastify/cors`) |
| **Database** | MongoDB Atlas / MongoDB 7 via Mongoose 8 (`dbName: devsync`) |
| **Execution & AI** | Docker CLI, Judge0 API, Wandbox API (C/C++ fallback), OpenAI Chat Completions API |
| **Deployment** | Docker Compose + Nginx, Render (`render.yaml`), Vercel (`vercel.json`), GitHub Actions |

---

## Project Structure

```text
├── client/                  # React + Vite + Monaco + xterm.js frontend
│   ├── public/              # Static assets (favicon.svg)
│   ├── src/
│   │   ├── collab/          # Yjs client, workspace sync, Monaco CRDT binding, remote cursors, WebRTC voice
│   │   ├── components/ide/  # TopBar, ActivityRail, FileExplorer, CodeEditor, BottomPanel, AI & modals
│   │   ├── pages/           # LandingPage, LoginPage, WorkspaceWelcomePage, WorkspacePage
│   │   ├── stores/          # Zustand workspace state & server persistence (useWorkspaceStore.ts)
│   │   └── utils/           # API client, inline AI provider, syntax diagnostics, language metadata
│   ├── nginx.conf           # Nginx reverse proxy for /api/* and /ws in Docker
│   └── vite.config.ts       # Dev proxy for /api and /ws -> localhost:4000
├── server/                  # Single-port Fastify + WebSocket backend
│   ├── scripts/build.mjs    # Low-memory TypeScript transpiler build script for Render
│   └── src/
│       ├── collab/          # yjsServer.ts (/ws/*), terminalServer.ts (/ws/terminal), voiceServer.ts (/ws/voice)
│       ├── db/              # MongoDB Atlas connection with DNS SRV fallback
│       ├── models/          # User, Project, ProjectFile, Execution, YjsDocument
│       ├── routes/          # auth.ts, projects.ts, execute.ts, ai.ts
│       ├── services/        # ai.ts, dockerExecutor.ts, localExecutor.ts
│       └── utils/           # JWT & cookie helpers (auth.ts)
├── shared/                  # Shared TypeScript interfaces (@devsync/shared)
│   └── types.ts
├── .github/workflows/       # Auto-deploy workflow for Render + Vercel
├── docker-compose.yml       # Full-stack Docker setup (+ optional local mongo profile)
├── Dockerfile.client        # Multi-stage Vite build -> Nginx 1.27
├── Dockerfile.server        # Multi-stage Node 22 build -> Fastify production image
├── render.yaml              # Render web service config
└── vercel.json              # Vercel SPA build & rewrite config
```

---

## Architecture Overview

### Single-Port Server & WebSocket Multiplexing
`server/src/index.ts` runs Fastify on `0.0.0.0:${PORT}` (default `4000`) and attaches three `ws` (`noServer: true`) servers onto the same `http.Server` via HTTP `upgrade` routing:
- **`/ws/<room>`** — Yjs CRDT synchronization and Awareness broadcasting, persisting binary document snapshots (`Y.encodeStateAsUpdate`) to MongoDB `YjsDocumentModel` every `500ms`.
- **`/ws/terminal`** — Interactive shell per connection (`node:22-alpine` container when `DOCKER_ENABLED=true`, otherwise host shell).
- **`/ws/voice`** — WebRTC SDP/ICE signaling room per `projectId` with JWT-verified owner moderation (`moderate-mute` / `force-mute`).

### REST API Endpoints
- **Health:** `GET /`, `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `GET /api/auth/github`, `GET /api/auth/github/callback`, `GET /api/auth/google`, `GET /api/auth/google/callback`
- **Projects & Files:** `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:slugOrId`, `PATCH /api/projects/:slugOrId`, `DELETE /api/projects/:slugOrId`, `GET /api/projects/invites/pending`, `POST /api/projects/:slugOrId/invites`, `POST /api/projects/:slugOrId/invites/respond`, `PATCH /api/projects/:slugOrId/collaborators`, `DELETE /api/projects/:slugOrId/collaborators/:target`, `GET /api/projects/:slugOrId/files`, `PUT /api/projects/:slugOrId/files`, `PUT /api/projects/:slugOrId/files/batch`, `PATCH /api/projects/:slugOrId/files/:nodeId/content`, `DELETE /api/projects/:slugOrId/files/:nodeId`
- **Execution:** `GET /api/execute/config`, `GET /api/executions`, `POST /api/execute`
- **AI Assistant:** `GET /api/ai/status`, `POST /api/ai/chat`, `POST /api/ai/complete`

---

## Prerequisites

- **Node.js** 18+ (tested with Node 22)
- **MongoDB** (MongoDB Atlas URI or local MongoDB via Docker Compose `local-db` profile)
- **Docker** *(optional — required only if `DOCKER_ENABLED=true` for container-isolated code/terminal execution)*

---

## Environment Variables

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

### Root `.env` (Backend)

| Variable | Description | Default / Example |
| --- | --- | --- |
| `PORT` | Backend HTTP + WebSocket port | `4000` |
| `CLIENT_ORIGIN` | Allowed frontend origin(s), comma-separated | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection string (`MONGO_URL` also supported) | `mongodb+srv://...` |
| `JWT_SECRET` | Secret for signing auth & OAuth state JWTs | *(replace in production)* |
| `JWT_EXPIRES_IN` | JWT lifetime | `7d` |
| `GITHUB_CLIENT_ID` | GitHub OAuth app client ID | — |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth app client secret | — |
| `GITHUB_CALLBACK_URL` | GitHub OAuth callback URL | `http://localhost:4000/api/auth/github/callback` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | — |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | — |
| `GOOGLE_CALLBACK_URL` | Google OAuth callback URL | `http://localhost:4000/api/auth/google/callback` |
| `DOCKER_ENABLED` | Run code & terminal in ephemeral Docker containers | `false` |
| `JUDGE0_API_URL` | Judge0 endpoint when `DOCKER_ENABLED=false` | `https://ce.judge0.com` |
| `JUDGE0_API_KEY` | Optional Judge0 / RapidAPI key | — |
| `JUDGE0_RAPIDAPI_HOST` | Optional RapidAPI host header | — |
| `JUDGE0_AUTH_HEADER` | Optional custom auth header name | — |
| `JUDGE0_WAIT` | Use Judge0 synchronous `?wait=true` | `false` |
| `EXECUTION_TIMEOUT_MS` | Execution timeout in milliseconds | `10000` (`15000` fallback in code) |
| `OPENAI_API_KEY` | OpenAI API key for AI chat & inline suggestions | — |
| `OPENAI_MODEL` | OpenAI model ID | `gpt-4o-mini` |

### Client `client/.env` (Production builds)
Leave unset locally to use Vite's `/api` and `/ws` proxy (`client/vite.config.ts`). For separate-origin production deployments (e.g., Vercel + Render), set:

```env
VITE_API_URL=https://innodev-project-rs1t.onrender.com
VITE_WS_URL=wss://innodev-project-rs1t.onrender.com/ws
```

---

## Local Development

1. Install workspace dependencies:
   ```bash
   npm install
   ```
2. Start both the Fastify backend (`:4000`) and Vite dev server (`:5173`):
   ```bash
   npm run dev
   ```
3. Useful workspace scripts:
   ```bash
   npm run dev:server   # Start backend only (tsx watch)
   npm run dev:client   # Start frontend only (Vite)
   npm run typecheck    # Typecheck shared, server, and client
   npm run build        # Build server (dist/) and client (client/dist/)
   ```

---

## Running with Docker Compose

Run the client (Nginx on `http://localhost:5173`) and server (`http://localhost:4000`):

```bash
docker compose up --build
```

To also start a local MongoDB 7 container (`mongodb://localhost:27017/devsync`):

```bash
docker compose --profile local-db up --build
```

---

## Cloud Deployment

- **Frontend (Vercel):** Live at `https://devsync-ide.vercel.app/` — configured in `vercel.json` (`npm --workspace=@devsync/client run build`, output `client/dist`, SPA rewrites to `/index.html`). Set `VITE_API_URL` and `VITE_WS_URL` in Vercel project settings.
- **Backend (Render):** Live at `https://innodev-project-rs1t.onrender.com` (health check: `https://innodev-project-rs1t.onrender.com/api/health`) — configured in `render.yaml` (`npm install --workspace=@devsync/shared --workspace=@devsync/server && npm --workspace=@devsync/server run build`).
- **CI/CD:** `.github/workflows/deploy.yml` triggers Render (`RENDER_DEPLOY_HOOK_URL`) and Vercel (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`) deployments on pushes to `feat/full-stack-auth-judge0-docker`.
