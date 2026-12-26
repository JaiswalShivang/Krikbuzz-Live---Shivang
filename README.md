# Krikbuzz Live

Real-time, horizontally scaled live cricket match centre built for sub-second WebSocket fan-out, zero-gap reconnect replay, live over predictions, moderated fan chat, and strictly grounded AI match intelligence. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full production topology, data flow, AI fallback chain, Web Push architecture, and trade-offs.

## Live Deployment

- **Frontend (Vercel):** https://krikbuzz-live-shivang.vercel.app
- **API & WebSocket Gateway (Azure VM + Caddy Auto TLS):** https://krikbuzz-live-api.centralindia.cloudapp.azure.com

### Demo Access

- **Fan Account (in-app):** Click **Sign In**, then use **Demo Fan Access → Auto-Fill** (`demo.fan@krikbuzz.live`) and submit, or create a new fan account via **Sign Up** / `POST /api/auth/signup` (server strictly assigns role `FAN` regardless of request payload).
- **Guest Mode:** Click **Watch Live Without Signing In** to inspect the live scoreboard, 2.5D pitch stage, ball-by-ball feed, G2 innings summaries, leaderboard, scorecard/graphs/overs/squads, and grounded **Ask AI**.
- **Seeded Matches:** `demo` (live looping `IND vs AUS`), `eng-vs-sa` (live looping `ENG vs SA`), and `nz-vs-pak` (completed 2-innings thriller). Admin credentials are configured privately via `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables and are not committed to the repository.

## Architecture

```mermaid
flowchart LR
  User["Fan Browser / Mobile PWA<br/>(Next.js 16 App Router + Zustand + Native WS + Canvas)"] -->|HTTPS| Vercel["Vercel Edge<br/>(Client Hosting)"]
  User -->|HTTPS /api/* & WSS /ws| Caddy["Caddy 2 (:80 / :443)<br/>Azure VM · Auto TLS"]
  Caddy -->|HTTP/1.1 internal proxy| Nginx["Nginx (:8080)<br/>Round-robin /api/* · least_conn /ws"]
  Nginx --> Api1["api-1 (Express + ws)<br/>Redis Leader Election"]
  Nginx --> Api2["api-2 (Express + ws)<br/>Redis Leader Election"]
  Api1 <-->|Pub/Sub · Sorted Sets · Push Hash · Rate Limit · Leader Lease| Redis[("Redis 7 Alpine (AOF)")]
  Api2 <-->|Pub/Sub · Sorted Sets · Push Hash · Rate Limit · Leader Lease| Redis
  Api1 <-->|Prisma Pool| Postgres[("PostgreSQL 16 Alpine")]
  Api2 <-->|Prisma Pool| Postgres
  Api1 -.->|Async non-blocking + fallback| AI["Gemini -> Groq -> Deterministic Fallback"]
  Api2 -.->|Async non-blocking + fallback| AI
  Api1 -.->|Fire-and-forget VAPID| Push["Browser Push Services (FCM / Web Push)"]
  Api2 -.->|Fire-and-forget VAPID| Push
```

## Requirements & Feature Checklist

| Requirement | Status | Implementation |
| --- | --- | --- |
| **M1** Auth & server-enforced roles | Implemented | Bcrypt password hashing, Bearer JWT (`requireAuth`, `requireAdmin`), forced `FAN` role on `/signup`, Redis IP rate limit on `/signup` & `/login`, seeded admin + `demo` fan & matches |
| **M2** Sequenced live feed & scorecard | Implemented | Globally monotonic `seq` per match (never resets to `1` on demo loop rollover), legal-ball-only over counter (`0.1`–`4.6`), cricket strike rotation, zero-`NaN` run rate, lenient `since` defaulting (`0`) |
| **M3** Sub-second WS fan-out & zero-gap replay | Implemented | Native `ws` hub at `/ws?matchId=<id>&since=<seq>`, per-socket `BUFFERING` queue -> Redis Sorted Set (`ZRANGEBYSCORE`) / Postgres fallback -> deduplicated flush & rollover reset handling |
| **M4** Over predictions & leaderboard | Implemented | `0-5`, `6-10`, `11+` buckets, Zod `400` validation, over-lock enforcement, DB unique constraint `(matchId, userId, innings, over)` (`409` on duplicate), `10/3/0` scoring, loop-reset clearing |
| **M5** Fan chat, rate limit & AI moderation | Implemented | Redis sliding-window rate limit (`5 req / 10s` -> `429`), `clientMsgId` idempotency (`EX 30 NX`), fast local filter + `550ms`-budgeted LLM moderation (`422`), persistent `+N` unread badges |
| **M6** Grounded AI commentary & Ask the Match | Implemented | Non-blocking async ball commentary (`maxTokens: 24`, `900ms` budget, active-viewer gate, fallback pool); `Ask the Match` grounded strictly on SQL `MATCH_DATA` JSON (`temperature: 0`) + Gemini -> Groq -> deterministic fallback guardrails |
| **M7** Responsive mobile-first UI & accessibility | Implemented | Next.js 16 + Tailwind CSS, Desktop Command Deck (`1440x900`) & Mobile App (`390x844`), WCAG 2.0 A/AA verified with `axe-core`, loading/empty/error states |
| **G1** Multi-instance WS hub & failover | Implemented | 2 API instances (`api-1`, `api-2`) behind Nginx `least_conn`, Redis Pub/Sub fan-out, atomic Lua Redis leader election for simulator |
| **G2** AI Innings Summary | Implemented | Async 3-highlight innings summary persisted to `InningsSummary`, broadcast via `innings_summary`, and rendered in both the live Ball-by-Ball feed and Scorecard drawer |
| **Bonus** Web Push, Offline PWA, Voice AI & SFX | Implemented | **VAPID Web Push wicket alerts** (`web-push` + Redis subscription store + `404`/`410` auto-prune + permission/iOS toast hints), **Offline PWA scorecard** (`sw.js` `krikbuzz-live-v6` + `localStorage` snapshot + offline banner + mobile-only Install), **Voice "Ask the match"** (Web Speech API `SpeechRecognition` + Ask AI `speechSynthesis` TTS), and **always-on 4/6/W stadium SFX + haptics** (Web Audio synth through `DynamicsCompressorNode` limiter + `navigator.vibrate`, gesture-unlocked & deduped by `seq`) |

## Quick Start (Local Stack)

```bash
# 1. Start PostgreSQL 16, Redis 7, api-1, api-2, and Nginx on :8080
docker compose up --build -d --wait

# 2. Start the Next.js frontend on :3000
cd client && pnpm install && pnpm build && pnpm start -p 3000
```

Open `http://localhost:3000` (API & WebSocket gateway at `http://localhost:8080`).

### Environment Variables

- **Backend (local `.env` / `docker-compose.yml` or VM `.env.prod` / `docker-compose.prod.yml`):**
  - Core & Auth: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `FRONTEND_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `DEMO_EMAIL`, `DEMO_PASSWORD`.
  - Realtime & Rate Limits: `SIMULATOR_ENABLED=true`, `SIMULATOR_INTERVAL_MS=2500`, `BALL_CACHE_LIMIT=250`, `MAX_WS_CONNECTIONS=5000`, `CHAT_RATE_LIMIT_MAX=5`, `CHAT_RATE_LIMIT_WINDOW_MS=10000`, `AUTH_RATE_LIMIT_MAX=30`, `AUTH_RATE_LIMIT_WINDOW_MS=60000`.
  - AI Fallback Chain: `GEMINI_API_KEY` / `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_SECONDARY_MODEL`, `GROQ_API_KEY`, `GROQ_MODELS`, `LLM_FALLBACK_API_KEY`, `LLM_FALLBACK_PROVIDER`, `LLM_FALLBACK_MODEL` (optional; deterministic grounded fallbacks activate cleanly if unset or quota-limited).
  - Web Push (VAPID): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (forwarded optionally into `api-1` and `api-2` in both `docker-compose.yml` and `docker-compose.prod.yml`).
- **Frontend (`client/.env.local` locally or Vercel project env):**
  - `NEXT_PUBLIC_API_URL` (e.g., `http://localhost:8080` locally or `https://krikbuzz-live-api.centralindia.cloudapp.azure.com` on Vercel).
  - `NEXT_PUBLIC_WS_URL` (e.g., `ws://localhost:8080` locally or `wss://krikbuzz-live-api.centralindia.cloudapp.azure.com` on Vercel).
  - No frontend VAPID key env var is needed: the client fetches the public key dynamically from `GET /api/push/vapid-public-key`.

## API & WebSocket Contract

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `200 { "status": "ok" }` with `X-Instance-Id` |
| `GET /api/ready` | Public | Pings Postgres (`SELECT 1`) + Redis (`PING`), returns `200` or `503` |
| `GET /api/metrics` | Public | Runtime metrics snapshot for the responding API instance |
| `POST /api/auth/signup` | Public | Creates `FAN` user (ignores client `role`), returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user, returns `{ token, user }` (`401` on invalid credentials) |
| `GET /api/matches` | Public | Lists matches with live scorecard summaries |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` ordered ascending for `seq > since` |
| `GET /api/matches/:id/summaries` | Public | Returns persisted G2 innings summaries (`innings`, 3 `highlights`) |
| `POST /api/matches/:id/simulate` | Admin | Manually advances next ball (supports `{}` or test delivery overrides; `401` unauth, `403` `FAN`, `200` `ADMIN`) |
| `POST /api/matches/:id/predictions` | Bearer | Submits `{ innings, over, bucket }` (`400` invalid, `409` locked/duplicate) |
| `GET /api/matches/:id/predictions/me` | Bearer | Lists the authenticated fan's predictions for `:id` |
| `GET /api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `GET /api/matches/:id/chat` | Public | Fetches recent chat messages for `:id` |
| `POST /api/matches/:id/chat` | Bearer | Sends `{ text, clientMsgId? }` (`429` rate limit, `422` moderation) |
| `POST /api/matches/:id/ask` | Public | Grounded Q&A `{ question }` -> `{ "answer": "..." }` |
| `GET /api/push/vapid-public-key` | Public | Returns `{ enabled, publicKey }` for browser `PushManager` subscription |
| `POST /api/push/subscribe` | Public | Stores Web Push subscription (`endpoint`, `keys.p256dh`, `keys.auth`, optional `matchId`) in Redis (`201`) |
| `DELETE /api/push/subscribe` | Public | Removes a Web Push subscription by `endpoint` (`200`) |
| `POST /api/tts` | Public | Standalone server Edge TTS route (returns `204` fallback on timeout; live ball-by-ball TTS commentary is removed from `client/`) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Real-time ball, commentary, chat, leaderboard, innings summary, and reset stream |

## Running the Full Test Suite

With the Docker backend (`:8080`) and Next.js frontend (`:3000`) running:

```bash
# Single command running server tests, client checks, live Phases A–G, and Playwright E2E/WCAG Phase H
npm run test:all
```

Individual commands:

```bash
# Server unit & contract tests (41 tests, 5 Vitest files)
npm --prefix server test

# Client lint, typecheck & unit tests (26 tests, 6 suites)
pnpm --dir client lint && npm --prefix client run typecheck && npm --prefix client test

# 7-phase live certification suite against Docker (:8080) or deployed URLs
npm run test:certify
# Against a deployed environment:
# BASE_URL=https://krikbuzz-live-api.centralindia.cloudapp.azure.com WS_URL=wss://krikbuzz-live-api.centralindia.cloudapp.azure.com/ws WEB_URL=https://krikbuzz-live-shivang.vercel.app npm run test:certify

# Playwright WCAG 2.0 A/AA + offline PWA + live E2E UI suite (:3000 + :8080)
npm run test:e2e
```

### Latest Verified Test & Benchmark Summary

- **Unit & Contract:** `41/41` server Vitest tests (5 files: `pushNotifications`, `scorecardAndScoring`, `replayAndMath`, `commentaryAndTts`, `apiContract`) + `26/26` client Node tests (6 suites: `pitchAndAudio`, `pushClient`, `pwaInstall`) + clean `eslint`, `tsc --noEmit`, and `next build`.
- **Phase A (API Contract & M1 Auth/RBAC):** `20/20` `/api/health` split `api-2:10, api-1:10`; `FAN=403`, `ADMIN=200`.
- **Phase C (300-Client WS Fan-out & 75-Client Storm, local Docker `:8080`):** `50` clients `6.9ms` P95, `150` clients `16.1ms` P95, `300` clients `11.9ms` P50 / `22.0ms` P95 / `24.5ms` P99 / `27.1ms` Max (`0` gaps, `0` dups); `75`-client simultaneous reconnect storm (`0` gaps, `0` dups).
- **Phase D & E (Predictions & Moderated Chat):** `10x` prediction race `1×201 / 9×409`; `20/20` chat WS fan-out in `2.0ms`; `5×201 / 3×429` sliding-window burst + retry idempotency; `3/3` adversarial moderation blocked (`422`).
- **Phase F & G (AI Grounding, G2 Summary, Multi-Instance Failover):** `5/5` grounded Q&A, `7/7` red-team refusals, `19ms` non-blocking WS ball emission, `3`-highlight G2 summary; `60` WS clients (`api-1:31, api-2:29`) survived `api-2` stop + `api-2` acquired Redis simulator leadership on `api-1` stop (`0` gaps, `0` dups).
- **Phase H (Playwright M7 + Bonus + Live E2E, production Next.js build on `:3000` + Docker `:8080`):** `5/5` passed (`0` skipped) across `1440×900` & `390×844` — `axe-core` WCAG 2.0 A/AA pass, `0` horizontal overflow, offline PWA reload pass, Ask AI voice control & Wicket Alerts bell visible, no SFX toggle button, and live signup/predict/chat/Ask AI flow with `0` console/page/5xx errors.

## Architecture & Scale Notes (Walkthrough Answers)

1. **How a reconnecting fan gets missed balls without gaps or duplicates:**
   On `/ws?matchId=<id>&since=<seq>`, `WsConnectionRegistry.beginMatchBuffering` places the socket into `BUFFERING` mode (`lastSentSeq = sinceSeq`) and `WebSocketGateway` ensures Redis Pub/Sub `match:<id>` is subscribed *before* querying `BallReplayService`. Missed deliveries are fetched from Redis Sorted Set `match:<id>:balls` (`ZRANGEBYSCORE`, falling back to PostgreSQL if `sinceSeq` predates the 250-ball cache window or on loop rollover where `sinceSeq < cycleStartSeq`). Replay balls (`seq > lastSentSeq`) are sent first, then `flushBufferAndGoLive` drains the buffered live queue skipping any `seq <= state.lastSentSeq` (with `demo` rollover emitting `match_reset` while continuing `seq` monotonically without resetting to `1`), before switching `mode` cleanly to `LIVE`.
2. **How we prevent the AI from inventing stats in "Ask the match" and commentary:**
   `MatchContextBuilder` builds a strict `MATCH_DATA` JSON snapshot directly from PostgreSQL deliveries (runs, wickets, overs, run rate, batting/bowling cards, over-by-over totals, fall of wickets) and `AiMatchService.askMatch` appends cross-innings `matchSummary` aggregates and calls the LLM at `temperature: 0` with instructions to answer exclusively from `MATCH_DATA` and return `"I can only answer questions using this match's data, and that information is not available."` otherwise. Out-of-scope queries and prompt injections are blocked deterministically, and if the LLM is unavailable or hits quota limits, a deterministic rule engine answers strictly from `MATCH_DATA` or returns the canonical refusal with zero fabricated numbers. Delivery commentary receives only current-ball fields (`batter`, `bowler`, `runs`, `isWicket`, `wicketType`, `extraType`), runs asynchronously off the WebSocket hot path with a `900ms` timeout, and uses a curated fallback pool on timeout/error.
3. **What breaks first at 100,000 concurrent fans and how we scale past it:**
   At 100,000 concurrent fans, single-process event-loop serialization/socket file descriptors (`ulimit`), PostgreSQL reconnect storms, and unbounded slow-client write buffers break first. Our design counters these with stateless horizontal API instances (`api-1`, `api-2`) fanned out via Redis Pub/Sub behind Nginx (round-robin HTTP `/api/*` + `least_conn` `/ws`), Redis Sorted Set replay (`ZRANGEBYSCORE`) + `cycleStartSeq` so reconnect bursts stay off PostgreSQL, `safeSend` per-socket backpressure (`64 KB` buffer cap dropping non-critical chat/commentary frames before `ball` deliveries), per-instance `MAX_WS_CONNECTIONS` caps (`1013`), and atomic Lua Redis leader election so only one replica emits `demo` deliveries at a time (further scaling to 100k+ would use Envoy/HAProxy sharding or a dedicated Rust/uWebSockets fan-out tier subscribed to Redis Streams/NATS and a CDN/edge cache for `GET /api/matches` + `/balls`).
