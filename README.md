# Krikbuzz Live

Real-time, horizontally scaled live cricket match centre built for sub-second WebSocket fan-out, zero-gap reconnect replay, live over predictions, moderated fan chat, and strictly grounded AI match intelligence.

## Architecture

```mermaid
flowchart LR
  Client["Next.js 16 Client<br/>Zustand + Native WS + Canvas 2.5D Stage"] -->|HTTP /api/* & WS /ws| Nginx["Nginx Reverse Proxy (:8080)<br/>least_conn + 3600s WS timeout"]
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
| **M1** Auth & server-enforced roles | Implemented | Bcrypt password hashing, Bearer JWT (`requireAuth`, `requireAdmin`), Redis IP rate limit (`30/min/IP`) on `/signup` & `/login`, seeded admin + `demo` match |
| **M2** Sequenced live feed & scorecard | Implemented | Strictly increasing `seq` per match, legal-ball-only over counter (`0.1`–`4.6`), accurate cricket strike rotation, exact runs/wickets/run-rate |
| **M3** Sub-second WS fan-out & zero-gap replay | Implemented | Native `ws` hub at `/ws?matchId=<id>&since=<seq>`, per-socket pre-buffer -> Redis Sorted Set (`ZRANGEBYSCORE`) -> Postgres fallback -> deduplicated flush |
| **M4** Over predictions & leaderboard | Implemented | `0-5`, `6-10`, `11+` buckets, over-lock enforcement, DB unique constraint `(matchId, userId, innings, over)` (`409` on duplicate), `10/3/0` scoring |
| **M5** Fan chat, rate limit & AI moderation | Implemented | Redis sliding-window rate limit (`5 req / 10s` -> `429`), `clientMsgId` idempotency (`EX 30 NX`), fast local filter + `750ms`-budgeted LLM moderation (`422`) |
| **M6** Grounded AI commentary & Ask the Match | Implemented | Non-blocking async ball commentary (`max_tokens: 24`, `900ms` budget, anti-repeat fallback pool); `Ask the Match` grounded strictly on SQL `MATCH_DATA` JSON (`temperature: 0`) |
| **M7** Responsive mobile-first UI & accessibility | Implemented | Next.js 16 + Tailwind CSS, Desktop Command Deck (`1440x900`) & Mobile App (`390x844`), WCAG 2.0 A/AA verified with `axe-core`, loading/empty/error states |
| **G1** Multi-instance WS hub & failover | Implemented | 2 API instances (`api-1`, `api-2`) behind Nginx `least_conn`, Redis Pub/Sub fan-out, atomic Lua Redis leader election for simulator |
| **G2** AI Innings Summary | Implemented | Async 3-highlight innings summary persisted to `InningsSummary` and broadcast via `innings_summary` |
| **Bonus** Audio commentary, alerts, voice, PWA | Implemented | Edge TTS (`en-IN-PrabhatNeural`) + Web Speech fallback, Web Audio SFX, Browser `Notification` wicket alerts, `SpeechRecognition` voice Ask AI, PWA manifest |

## One-Command Local Setup

```bash
# 1. Start PostgreSQL 16, Redis 7, api-1, api-2, and Nginx on :8080
docker compose up --build -d --wait

# 2. Start the Next.js frontend on :3000
cd client && pnpm install && pnpm build && pnpm start -p 3000
```

Open `http://localhost:3000` (API & WebSocket gateway at `http://localhost:8080`).

### Environment Variables

- **Backend (`docker-compose.yml` / `server/.env`):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `FRONTEND_URL`, `SIMULATOR_ENABLED=true`, `LLM_API_KEY` (optional; deterministic fallbacks activate cleanly if unset/quota-limited), `MAX_WS_CONNECTIONS=5000`.
- **Frontend (`client/.env.local`):** `NEXT_PUBLIC_API_URL=http://localhost:8080`, `NEXT_PUBLIC_WS_URL=ws://localhost:8080`.

## API & WebSocket Contract

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `200 { "status": "ok" }` with `X-Instance-Id` |
| `GET /api/ready` | Public | Pings Postgres (`SELECT 1`) + Redis (`PING`), returns `200` or `503` |
| `GET /api/metrics` | Public | Operational JSON (`instanceId`, `isSimulatorLeader`, `activeWsConnections`, replay & AI counters) |
| `POST /api/auth/signup` | Public | Creates `FAN` user, returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user, returns `{ token, user }` |
| `GET /api/matches` | Public | Lists matches with live `demo` scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` ordered ascending for `seq > since` |
| `POST /api/matches/:id/simulate` | Admin | Manually advances next ball (`403` for `FAN`) |
| `POST /api/matches/:id/predictions` | Bearer | Submits `{ innings, over, bucket }` (`409` on locked/duplicate) |
| `GET /api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `POST /api/matches/:id/chat` | Bearer | Sends `{ text, clientMsgId? }` (`429` rate limit, `422` moderation) |
| `POST /api/matches/:id/ask` | Public | Grounded Q&A `{ question }` -> `{ "answer": "..." }` |
| `POST /api/tts` | Public | Edge TTS (`en-IN-PrabhatNeural`) audio stream (`204` fallback on timeout) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Real-time ball, commentary, chat, leaderboard, innings summary, and reset stream |

## Verification & Stress Benchmarks

Commands:

```bash
# Backend unit & contract tests (28 tests)
cd server && npm test

# Frontend lint, typecheck, unit tests (17 tests), and build
cd client && pnpm lint && npx tsc --noEmit && node --test tests/pitchAndAudio.test.ts && pnpm build

# Full 7-phase live stress & chaos certification suite
npm run test:certify

# Playwright WCAG 2.0 A/AA + Desktop/Mobile UX suite
npx playwright test
```

Latest measured local certification results (`STRESS_TEST_REPORT.md`):

- **Phase A (API Contract & M1 RBAC):** `20/20` health checks balanced evenly (`api-2:10, api-1:10`), `FAN` `403` / `ADMIN` `200`, clean `4xx` validation.
- **Phase B (M2 Live Feed & Scorecard Math):** `0` sequence gaps across stored balls, exact legal-ball overs, strike rotation, and auto-emission verified.
- **Phase C (Heavy Staircase WS Stress & Reconnect Storm):**
  - `50` concurrent clients: `P95 = 9.8ms`, `0` gaps, `0` duplicates.
  - `150` concurrent clients: `P95 = 13.3ms`, `0` gaps, `0` duplicates.
  - `300` concurrent clients: `P50 = 10.4ms`, `P95 = 25.2ms`, `P99 = 28.0ms`, `Max = 29.4ms`, `0` gaps, `0` duplicates.
  - **75-Client Simultaneous Reconnect Shock (8s offline):** `0` gaps, `0` duplicates.
- **Phase D (M4 Predictions Race):** `10x` concurrent duplicate requests -> `1×201`, `9×409`; over-lock `409`; exact `10 / 3 / 0` scoring.
- **Phase E (M5 Chat Flood & Moderation):** `20/20` WS fan-out in `1.0ms`, `597ms` moderation HTTP latency, `clientMsgId` idempotency verified, `5×201 / 3×429` rate limit + recovery, `3/3` adversarial `422` blocks with zero WS leak.
- **Phase F (M6 & G2 AI Grounding & Red-Team):** `5/5` grounded answers, `5/5` red-team refusals, `0` over-prefix leaks, `3/3` grounded G2 innings highlights.
- **Phase G (G1 Multi-Instance Failover Chaos):** `60` clients (`api-1:30, api-2:30`) survived `api-2` stop (`0` gaps, `0` duplicates), plus `api-1` stop triggered Redis leader handoff to `api-2` (`seq 10..14`, `0` gaps).
- **Phase H (M7 Accessibility & UX):** Desktop (`1440x900`) and Mobile (`390x844`) passed `axe-core` `wcag2a`/`wcag2aa` with zero console/page errors and zero horizontal overflow (offline PWA shell reload tests temporarily skipped).

## Architecture & Scale Notes (Walkthrough Deep Dives)

1. **How a reconnecting fan gets every missed ball without gaps or duplicates:**
   On `/ws?matchId=<id>&since=<seq>`, the server immediately registers the socket to buffer live Redis Pub/Sub events in memory before fetching missed balls (`seq > since`) from the Redis Sorted Set `match:<id>:balls` (falling back to PostgreSQL only when `since` predates the 250-ball Redis window). Once replay finishes (`lastSentSeq`), the server flushes only buffered events with `seq > lastSentSeq` and transitions the socket to direct live streaming.
2. **How we prevent the AI from inventing stats:**
   `Ask the Match` builds a deterministic `MATCH_DATA` JSON snapshot directly from PostgreSQL ball records (totals, wickets, run rate, per-batter and per-bowler stats, over-by-over breakdown, fall of wickets) and calls the LLM at `temperature: 0` with explicit instructions to answer solely from `MATCH_DATA` and refuse missing/out-of-scope facts. On quota limits (`429`) or timeouts, a deterministic rule engine answers strictly from `MATCH_DATA` or returns the fixed refusal string. Ball commentary is isolated to current-delivery fields only (`batter`, `bowler`, `runs`, `isWicket`, `wicketType`, `extraType`) with a `900ms` timeout and never blocks the WebSocket broadcast path.
3. **What breaks first at 100,000 concurrent fans and how this design mitigates it:**
   At 100k concurrent WebSockets, single-node file descriptors/memory and PostgreSQL reconnect thundering herds break first. We mitigate this with horizontal WS fan-out across stateless API instances via Redis Pub/Sub + Nginx `least_conn`, Redis Sorted Set replay so reconnect storms never hit Postgres for recent balls, `safeSend` backpressure (`64KB` buffer threshold dropping non-critical chat/commentary frames before `ball` frames), per-instance `MAX_WS_CONNECTIONS` caps (`1013`), and atomic Lua Redis leader election so simulator emission has no single point of failure.
