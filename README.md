# Krikbuzz Live

Real-time, horizontally scaled live cricket match centre built for sub-second WebSocket fan-out, zero-gap reconnect replay, live over predictions, moderated fan chat, and strictly grounded AI match intelligence. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full production topology, data flow, AI fallback chain, and trade-offs.

## Architecture

```mermaid
flowchart LR
  Client["Next.js 16 Client (PWA)<br/>Zustand + Native WS + 2.5D Stadium Canvas"] -->|HTTP /api/* & WS /ws| Nginx["Nginx Reverse Proxy (:8080)<br/>Round-robin HTTP / least_conn WS"]
  Nginx --> Api1["api-1 (Express + ws)<br/>Redis Leader Election"]
  Nginx --> Api2["api-2 (Express + ws)<br/>Redis Leader Election"]
  Api1 <-->|Pub/Sub + Sorted Set + Rate Limit + Idempotency| Redis[("Redis 7 Alpine")]
  Api2 <-->|Pub/Sub + Sorted Set + Rate Limit + Idempotency| Redis
  Api1 <-->|Prisma Pool| Postgres[("PostgreSQL 16")]
  Api2 <-->|Prisma Pool| Postgres
  Api1 -.->|Async Non-Blocking| AI["Gemini / Groq + Edge TTS + Deterministic Fallback"]
  Api2 -.->|Async Non-Blocking| AI
```

## Requirements & Feature Checklist

| Requirement | Status | Implementation |
| --- | --- | --- |
| **M1** Auth & server-enforced roles | Implemented | Bcrypt password hashing, Bearer JWT (`requireAuth`, `requireAdmin`), forced `FAN` role on `/signup`, Redis IP rate limit on `/signup` & `/login`, seeded admin + `demo` match |
| **M2** Sequenced live feed & scorecard | Implemented | Globally monotonic `seq` per match (never resets to `1` on demo loop rollover), legal-ball-only over counter (`0.1`–`4.6`), cricket strike rotation, zero-`NaN` run rate, lenient `since` defaulting (`0`) |
| **M3** Sub-second WS fan-out & zero-gap replay | Implemented | Native `ws` hub at `/ws?matchId=<id>&since=<seq>`, per-socket `BUFFERING` queue -> Redis Sorted Set (`ZRANGEBYSCORE`) / Postgres fallback -> deduplicated flush & rollover reset handling |
| **M4** Over predictions & leaderboard | Implemented | `0-5`, `6-10`, `11+` buckets, Zod `400` validation, over-lock enforcement, DB unique constraint `(matchId, userId, innings, over)` (`409` on duplicate), `10/3/0` scoring |
| **M5** Fan chat, rate limit & AI moderation | Implemented | Redis sliding-window rate limit (`5 req / 10s` -> `429`), `clientMsgId` idempotency (`EX 30 NX`), fast local filter + `550ms`-budgeted LLM moderation (`422`) |
| **M6** Grounded AI commentary & Ask the Match | Implemented | Non-blocking async ball commentary (`maxTokens: 24`, `900ms` budget, fallback pool); `Ask the Match` grounded strictly on SQL `MATCH_DATA` JSON (`temperature: 0`) + deterministic fallback guardrails |
| **M7** Responsive mobile-first UI & accessibility | Implemented | Next.js 16 + Tailwind CSS, Desktop Command Deck (`1440x900`) & Mobile App (`390x844`), WCAG 2.0 A/AA verified with `axe-core`, loading/empty/error states |
| **G1** Multi-instance WS hub & failover | Implemented | 2 API instances (`api-1`, `api-2`) behind Nginx `least_conn`, Redis Pub/Sub fan-out, atomic Lua Redis leader election for simulator |
| **G2** AI Innings Summary | Implemented | Async 3-highlight innings summary persisted to `InningsSummary` and broadcast via `innings_summary` |
| **Bonus** Audio, alerts, voice AI, PWA | Implemented | Edge TTS (`en-IN-PrabhatNeural`) + Web Speech fallback, Web Audio SFX, Browser `Notification` wicket alerts, `SpeechRecognition` voice Ask AI, installable PWA (`sw.js`, `manifest.json`, mobile-only Install) |

## Quick Start (Local Stack)

```bash
# 1. Start PostgreSQL 16, Redis 7, api-1, api-2, and Nginx on :8080
docker compose up --build -d --wait

# 2. Start the Next.js frontend on :3000
cd client && pnpm install && pnpm build && pnpm start -p 3000
```

Open `http://localhost:3000` (API & WebSocket gateway at `http://localhost:8080`).

### Environment Variables

- **Backend (`docker-compose.yml` / `server/.env`):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `FRONTEND_URL`, `SIMULATOR_ENABLED=true`, `SIMULATOR_INTERVAL_MS=2500`, `GEMINI_API_KEY` / `LLM_API_KEY` (optional; deterministic fallbacks activate cleanly if unset/quota-limited), `MAX_WS_CONNECTIONS=5000`.
- **Frontend (`client/.env.local`):** `NEXT_PUBLIC_API_URL=http://localhost:8080`, `NEXT_PUBLIC_WS_URL=ws://localhost:8080`.

## API & WebSocket Contract

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `200 { "status": "ok" }` with `X-Instance-Id` |
| `GET /api/ready` | Public | Pings Postgres (`SELECT 1`) + Redis (`PING`), returns `200` or `503` |
| `POST /api/auth/signup` | Public | Creates `FAN` user (ignores client `role`), returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user, returns `{ token, user }` (`401` on invalid credentials) |
| `GET /api/matches` | Public | Lists matches with live `demo` scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` ordered ascending for `seq > since` |
| `POST /api/matches/:id/simulate` | Admin | Manually advances next ball (supports `{}` or explicit test delivery overrides; `401` unauth, `403` `FAN`, `200` `ADMIN`) |
| `POST /api/matches/:id/predictions` | Bearer | Submits `{ innings, over, bucket }` (`400` invalid, `409` locked/duplicate) |
| `GET /api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `POST /api/matches/:id/chat` | Bearer | Sends `{ text, clientMsgId? }` (`429` rate limit, `422` moderation) |
| `POST /api/matches/:id/ask` | Public | Grounded Q&A `{ question }` -> `{ "answer": "..." }` |
| `POST /api/tts` | Public | Edge TTS (`en-IN-PrabhatNeural`) audio stream (`204` fallback on timeout) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Real-time ball, commentary, chat, leaderboard, innings summary, and reset stream |

## Running the Full Test Suite

With the Docker backend (`:8080`) and Next.js frontend (`:3000`) running:

```bash
# Single command running server tests, client checks, live Phases A–G, and Playwright E2E/WCAG Phase H
npm run test:all
```

Individual commands:

```bash
# Server unit & contract tests (38 tests)
npm --prefix server test

# Client lint, typecheck & unit tests (23 tests)
pnpm --dir client lint && npm --prefix client run typecheck && npm --prefix client test

# 7-phase live certification suite against Docker (:8080) or deployed URLs
npm run test:certify
# Against a deployed environment:
# BASE_URL=https://api.example.com WS_URL=wss://api.example.com/ws WEB_URL=https://app.example.com npm run test:certify

# Playwright WCAG 2.0 A/AA + offline PWA + live E2E UI suite (:3000 + :8080)
npm run test:e2e
```

### Latest Verified Live Benchmark Summary (`http://localhost:8080` + `http://localhost:3000`)

- **Unit & Contract:** `38/38` server Vitest tests + `23/23` client Node tests + clean `eslint` / `tsc` / `next build`.
- **Phase A (API Contract & M1 Auth/RBAC):** `20/20` `/api/health` split `api-2:10, api-1:10`; `FAN=403`, `ADMIN=200`.
- **Phase C (300-Client WS Fan-out & 75-Client Storm):** `50` clients `6.9ms` P95, `150` clients `16.1ms` P95, `300` clients `11.9ms` P50 / `22.0ms` P95 / `24.5ms` P99 / `27.1ms` Max (`0` gaps, `0` dups); `75`-client simultaneous reconnect storm (`0` gaps, `0` dups).
- **Phase D & E (Predictions & Moderated Chat):** `10x` prediction race `1×201 / 9×409`; `20/20` chat WS fan-out in `2.0ms`; `5×201 / 3×429` sliding-window burst + retry idempotency; `3/3` adversarial moderation blocked (`422`).
- **Phase F & G (AI Grounding, G2 Summary, Multi-Instance Failover):** `5/5` grounded Q&A, `7/7` red-team refusals, `19ms` non-blocking WS ball emission, `3`-highlight G2 summary (`56/3`); `60` WS clients (`api-1:31, api-2:29`) survived `api-2` stop + `api-2` acquired Redis simulator leadership on `api-1` stop (`0` gaps, `0` dups).
- **Phase H (Playwright M7 + PWA Offline + E2E):** `5/5` passed (`0` skipped) across `1440x900` & `390x844` (axe-core WCAG 2.0 A/AA pass, `0` overflow, offline PWA reload pass, live signup/predict/chat/Ask AI pass).

## Architecture & Scale Notes (Walkthrough Answers)

1. **How a reconnecting fan gets missed balls without gaps or duplicates:**
   On `/ws?matchId=<id>&since=<seq>`, `WsConnectionRegistry.beginMatchBuffering` places the socket into `BUFFERING` mode (`lastSentSeq = sinceSeq`) and `WebSocketGateway` ensures Redis Pub/Sub `match:<id>` is subscribed *before* querying `BallReplayService`. Missed deliveries are fetched from Redis Sorted Set `match:<id>:balls` (`ZRANGEBYSCORE`, falling back to PostgreSQL if `sinceSeq` predates the 250-ball cache window or on loop rollover where `sinceSeq < cycleStartSeq`). Replay balls (`seq > lastSentSeq`) are sent first, then `flushBufferAndGoLive` drains the buffered live queue skipping any `seq <= state.lastSentSeq` (with `demo` rollover emitting `match_reset` while continuing `seq` monotonically without resetting to `1`), before switching `mode` cleanly to `LIVE`.
2. **How we prevent the AI from inventing stats in "Ask the match" and commentary:**
   `MatchContextBuilder` builds a strict `MATCH_DATA` JSON snapshot directly from PostgreSQL deliveries (runs, wickets, overs, run rate, batting/bowling cards, over-by-over totals, fall of wickets) and `AiMatchService.askMatch` appends cross-innings `matchSummary` aggregates and calls the LLM at `temperature: 0` with instructions to answer exclusively from `MATCH_DATA` and return `"I can only answer questions using this match's data, and that information is not available."` otherwise. Out-of-scope queries and prompt injections are blocked deterministically, and if the LLM is unavailable or hits quota limits, a deterministic rule engine answers strictly from `MATCH_DATA` or returns the canonical refusal with zero fabricated numbers. Delivery commentary receives only current-ball fields (`batter`, `bowler`, `runs`, `isWicket`, `wicketType`, `extraType`), runs asynchronously off the WebSocket hot path with a `900ms` timeout, and uses a curated fallback pool on timeout/error.
3. **What breaks first at 100,000 concurrent fans and how we scale past it:**
   At 100,000 concurrent fans, single-process event-loop serialization/socket file descriptors (`ulimit`), PostgreSQL reconnect storms, and unbounded slow-client write buffers break first. Our design counters these with stateless horizontal API instances (`api-1`, `api-2`) fanned out via Redis Pub/Sub behind Nginx (round-robin HTTP `/api/*` + `least_conn` `/ws`), Redis Sorted Set replay (`ZRANGEBYSCORE`) + `cycleStartSeq` so reconnect bursts stay off PostgreSQL, `safeSend` per-socket backpressure (`64 KB` buffer cap dropping non-critical chat/commentary frames before `ball` deliveries), per-instance `MAX_WS_CONNECTIONS` caps (`1013`), and atomic Lua Redis leader election so only one replica emits `demo` deliveries at a time (further scaling to 100k+ would use Envoy/HAProxy sharding or a dedicated Rust/uWebSockets fan-out tier subscribed to Redis Streams/NATS and a CDN/edge cache for `GET /api/matches` + `/balls`).
