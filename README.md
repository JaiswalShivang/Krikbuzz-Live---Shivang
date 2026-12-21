# Krikbuzz Live

Real-time cricket broadcast telemetry, live over predictions, moderated fan chat, and strictly grounded AI match intelligence.

- **Backend (`/server`):** Node.js 26 LTS, TypeScript, Express 5, native `ws`, Prisma 7, PostgreSQL 16, Redis 7 (`ioredis`), Nginx load balancer.
- **Frontend (`/client`):** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Zustand 5, PWA (`manifest.json` + service worker), Web Speech API voice queries.

## Architecture

```mermaid
flowchart LR
    Client["Next.js 16 Client (Vercel / :3000)"]
    Nginx["Nginx Reverse Proxy (:8080)"]
    API1["api-1 (RUN_SIMULATOR=true, WS + REST)"]
    API2["api-2 (RUN_SIMULATOR=false, WS + REST)"]
    Redis["Redis 7 (Pub/Sub match:<id> + ZSET + Rate Limit)"]
    PG["PostgreSQL 16 (Prisma 7)"]
    AI["Async AI Worker (Commentary, Summaries, Ask)"]
    LLM["Gemini 2.5 Flash / Groq (LLM_API_KEY)"]

    Client -->|"HTTPS /api/* & WSS /ws"| Nginx
    Nginx --> API1
    Nginx --> API2
    API1 <-->|"Pub/Sub + ZSET"| Redis
    API2 <-->|"Pub/Sub + ZSET"| Redis
    API1 <--> PG
    API2 <--> PG
    API1 -.->|"non-blocking"| AI
    API2 -.->|"non-blocking"| AI
    AI --> LLM
```

```text
Browser / Vercel Client
         |
         v
   Nginx (:8080)  ---- /api/* & /ws (Upgrade) ----+
         |                                         |
         v                                         v
  api-1 (Simulator + WS)                    api-2 (WS + REST)
         |   \                                 /   |
         |    +---> Redis 7 (Pub/Sub, ZSET) <-+    |
         +--------> PostgreSQL 16 (Prisma) <-------+
         |
         +--> Async AI (Commentary / Summary / Ask) --> Gemini 2.5 Flash | Groq
```

## Quick Start (One Command)

Start PostgreSQL, Redis, `api-1`, `api-2`, and Nginx:

```bash
docker compose up --build
```

Run the frontend locally in another terminal:

```bash
pnpm --dir client install
pnpm --dir client dev
```

Open `http://localhost:3000`. Seeded admin credentials (override via `.env`):

- Email: `admin@krikbuzz.live`
- Password: `Admin@123456`

## Environment Variables

### Backend (`.env` / `docker-compose.yml`)

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | HTTP and WebSocket port inside container | `4000` |
| `DATABASE_URL` | PostgreSQL 16 connection string | Set by Compose |
| `REDIS_URL` | Redis 7 connection string | `redis://redis:6379` |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:3000` |
| `JWT_SECRET` | Shared HS256 signing secret across instances | Required (16+ chars) |
| `LLM_API_KEY` | Gemini 2.5 Flash or Groq API key (optional) | Empty (uses grounded fallback) |
| `LLM_PROVIDER` | `auto`, `gemini`, or `groq` (`gsk_` auto-detects Groq) | `auto` |
| `LLM_MODEL` | Optional model override | `gemini-2.5-flash` / `llama-3.3-70b-versatile` |
| `SIMULATOR_INTERVAL_MS` | Demo match delivery cadence | `2500` |

### Frontend (Vercel)

| Variable | Example |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://api.your-domain.com` (local: `http://localhost:8080`) |
| `NEXT_PUBLIC_WS_URL` | `wss://api.your-domain.com` (local: `ws://localhost:8080`) |

## Key API Endpoints

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`200 { "status": "ok" }`) |
| `POST /api/auth/signup` | Public | Register `FAN` account, returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticate user, returns `{ token, user }` |
| `GET /api/matches` | Public | List matches with live computed scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Catch-up balls with `seq > since` ascending |
| `POST /api/matches/:id/simulate` | Admin | Trigger next ball manually (`403` for fans) |
| `POST /api/matches/:id/predictions` | Auth | Predict next over (`0-5`, `6-10`, `11+`), locks once started |
| `GET /api/matches/:id/leaderboard` | Public | Ranked fan leaderboard |
| `POST /api/matches/:id/chat` | Auth | Moderated chat (`429` over 5/10s, `422` if abusive) |
| `POST /api/matches/:id/ask` | Public | Grounded match Q&A (`temperature: 0`) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Live fan-out + zero-gap reconnect replay |

## Verification & Benchmarks

Run the Vitest + Supertest contract and unit test suite:

```bash
npm test
```

Run the 50-client WebSocket fan-out and reconnect replay benchmark against local Docker:

```bash
npm run test:load
```

Run the benchmark against any deployed environment:

```bash
npm --prefix server run test:load -- --url wss://api.your-domain.com/ws?matchId=demo&since=0
```

## Architecture & Scale Notes

### 1. Zero-Gap Reconnect Replay

When a client connects to `/ws?matchId=<id>&since=<seq>`, the gateway executes a race-free four-step handoff:

1. **Buffer:** Immediately registers the socket in `BUFFERING` mode and awaits the Redis subscription on `match:<id>` (coalescing concurrent first subscribers via `pendingSubscribes`) before any history read.
2. **Fetch:** Queries Redis Sorted Set `match:<id>:balls` with `ZRANGEBYSCORE (<since> +inf` for missed balls, falling back transparently to PostgreSQL when Redis is cold or trimmed past 200 balls.
3. **Deduplicate:** Streams missed balls ascending while advancing `lastSentSeq`, then synchronously drains the in-memory buffer, dropping any `"type": "ball"` with `seq <= lastSentSeq` and resetting `lastSentSeq = 0` on `match_reset`.
4. **Flush & Go Live:** Switches the socket atomically to `LIVE` mode (zero `await` between buffer drain and mode flip) and emits `replay_complete`.

### 2. Zero-Hallucination AI Grounding

- **Ask the Match** queries PostgreSQL through `MatchContextBuilder` to build a strict JSON snapshot containing exact score, overs, run rate, batting/bowling tables, over-by-over totals, and fall of wickets.
- The LLM is invoked with `temperature: 0` and a strict system instruction to answer **only** from `MATCH_DATA` and emit an exact refusal phrase for anything absent (weather, venues, biographies, predictions).
- **Ball Commentary** and **Innings Summaries** run asynchronously via non-blocking lifecycle observers after the ball event is already broadcast over Redis Pub/Sub, so LLM latency never blocks the hot path.

### 3. What Breaks First at 100,000 Fans (and How This Architecture Mitigates It)

1. **WebSocket file descriptors & single-node memory:** A single Node.js process hits OS descriptor limits, GC pressure, and fan-out CPU saturation well before 100k sockets. Running stateless `api-*` replicas behind Nginx with Redis Pub/Sub (`match:<id>`) lets connections scale horizontally while `RUN_SIMULATOR=true` stays pinned to a single leader instance.
2. **Reconnect thundering herd on PostgreSQL:** If a brief network blip drops 50k fans simultaneously and every reconnect hits `SELECT * FROM "Ball"`, PostgreSQL pools saturate instantly. Caching the latest 200 balls in Redis Sorted Set `match:<id>:balls` and the latest scorecard in `match:<id>:scorecard` absorbs almost all reconnect replays in sub-millisecond memory reads, leaving PostgreSQL strictly for durable writes and deep historical fallbacks.
