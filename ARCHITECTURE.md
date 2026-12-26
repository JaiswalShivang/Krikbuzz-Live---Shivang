# Krikbuzz Live — System Architecture

Krikbuzz Live is a horizontally scaled, real-time cricket match centre engineered for sub-second WebSocket fan-out, zero-gap reconnect replay, live over predictions, moderated fan chat, and strictly grounded AI match intelligence.

## System Topology

```mermaid
flowchart LR
  User["Fan Browser / Mobile PWA<br/>(Next.js 16 App Router + Zustand + Native WS + Canvas)"] -->|HTTPS| Vercel["Vercel Edge<br/>(krikbuzz-live-shivang.vercel.app)"]
  User -->|HTTPS /api/* & WSS /ws| Caddy["Caddy 2 (:80 / :443)<br/>Azure VM · Auto TLS (Let's Encrypt)"]
  Caddy -->|HTTP/1.1 internal proxy| Nginx["Nginx (:8080)<br/>Round-robin /api/* · least_conn /ws"]
  Nginx --> Api1["api-1 (Node / Express / ws)<br/>Redis Leader Election"]
  Nginx --> Api2["api-2 (Node / Express / ws)<br/>Redis Leader Election"]
  Api1 <-->|Pub/Sub · Sorted Sets · Push Hash · Rate Limit · Idempotency · Leader Lease| Redis[("Redis 7 Alpine (AOF)")]
  Api2 <-->|Pub/Sub · Sorted Sets · Push Hash · Rate Limit · Idempotency · Leader Lease| Redis
  Api1 <-->|Prisma / pg Pool| Postgres[("PostgreSQL 16 Alpine")]
  Api2 <-->|Prisma / pg Pool| Postgres
  Api1 -.->|Non-blocking async + fallback| AI["Gemini -> Groq -> Deterministic Fallback"]
  Api2 -.->|Non-blocking async + fallback| AI
  Api1 -.->|Fire-and-forget VAPID| Push["Browser Push Services (FCM / Web Push)"]
  Api2 -.->|Fire-and-forget VAPID| Push
```

```text
Fan Browser (PWA)
  ├─ Static / SSR UI ────────► Vercel (https://krikbuzz-live-shivang.vercel.app)
  └─ /api/* & /ws ───────────► Azure VM: Caddy 2 (:80/:443, Auto TLS)
                                 (https://krikbuzz-live-api.centralindia.cloudapp.azure.com)
                                 └─► Nginx (:8080 internal, least_conn for /ws)
                                       ├─► api-1:4000 (Express + ws)
                                       └─► api-2:4000 (Express + ws)
                                             ├─► Redis 7 (Pub/Sub, ball ZSET, push hash, locks, rate limits, idempotency)
                                             ├─► PostgreSQL 16 (Prisma source of truth)
                                             ├─► Gemini -> Groq -> Deterministic fallback (async, timeout-budgeted)
                                             └─► Web Push / VAPID (fire-and-forget wicket alerts)
```

In production (`docker-compose.prod.yml`), only `caddy` binds host ports `80` and `443` (`443/udp`). `nginx`, `api-1`, `api-2`, `postgres`, and `redis` stay strictly on the internal Docker network. A one-shot `migrate` container executes `npx prisma migrate deploy` before `api-1` and `api-2` boot.

---

## Real-Time Data Flow (<1s Fan-Out & Zero-Gap Reconnect Replay)

1. **Delivery emission & fan-out:**
   - `MatchSimulationService.simulateNextBall` persists the next delivery in a PostgreSQL transaction via `PrismaMatchRepository.persistNextBall`, incrementing `Match.lastSeq` monotonically.
   - It appends the ball to Redis Sorted Set `match:<id>:balls` (`RedisBallCache`, capped by `BALL_CACHE_LIMIT=250`), updates the cached scorecard, and publishes `{ type: "ball", matchId, seq, ... }` to Redis Pub/Sub channel `match:<id>`.
   - Both `api-1` and `api-2` subscribe to `match:<id>` and push the frame directly to every connected local socket. Async observers (`AiCommentaryObserver`, `OverScoringObserver`, `InningsSummaryObserver`) run off the critical emission path so slow LLM calls never delay ball delivery.
2. **Zero-gap reconnect catch-up (`WS /ws?matchId=<id>&since=<seq>`):**
   - `WsConnectionRegistry.beginMatchBuffering` places the incoming socket in `BUFFERING` mode with `lastSentSeq = sinceSeq`.
   - `WebSocketGateway` ensures the instance is subscribed to Redis Pub/Sub `match:<id>` *before* querying history so no live event slips between query and subscribe.
   - `BallReplayService` reads deliveries with `seq > sinceSeq` from Redis Sorted Set `match:<id>:balls` (`ZRANGEBYSCORE`), falling back to PostgreSQL when `sinceSeq` predates the 250-ball cache window or on loop rollover (`sinceSeq > 0 && sinceSeq < cycleStartSeq`).
   - Replayed balls are sent in strict ascending `seq` order, then `flushBufferAndGoLive` drains any live events buffered during replay while deduplicating (`seq <= state.lastSentSeq`), and transitions the socket to `LIVE` mode.
3. **Client resilience:**
   - `MatchWebSocketClient` reconnects with exponential backoff (`MIN_BACKOFF_MS=1000` to `MAX_BACKOFF_MS=20000`), listens to browser `online`/`offline` events, tracks `lastSeq` from the live feed, and sends `since=<lastSeq>` on reconnect so missed deliveries replay cleanly without gaps or duplicates.

---

## Always-Live Looping Simulator & Leader Election

- **Interval & configuration:** Controlled by `SIMULATOR_ENABLED=true` (or `RUN_SIMULATOR=true`) and `SIMULATOR_INTERVAL_MS` (default `2500` ms). Both `api-1` and `api-2` run the simulator worker loop in production so neither instance is a single point of failure.
- **Distributed leader election (`server/src/infrastructure/RedisLeaderElection.ts`):**
  - Uses atomic Lua scripts for **acquire/renew** (`ACQUIRE_OR_RENEW_SCRIPT`: sets lease with `PX 9000` if absent, or extends `PEXPIRE 9000` only if held by the same `instanceId`) and **release** (`RELEASE_SCRIPT`: deletes only if owned).
  - Lease TTL is `9000` ms and renewal runs every `3000` ms. Only the active leader emits scheduled deliveries.
  - On graceful shutdown (`SIGTERM`/`SIGINT`), the leader releases its lease immediately; on abrupt crash, the standby instance acquires leadership once the `9000` ms lease expires.
- **Automatic loop rollover & old-cycle pruning (`PrismaMatchRepository.persistNextBall`):**
  - For looping matches (`demo` and `eng-vs-sa`), once a match finishes and the next tick triggers `plan.resetFirst`, a single Prisma transaction executes:
    - `tx.ball.deleteMany({ where: { matchId } })`
    - `tx.prediction.deleteMany({ where: { matchId } })`
    - `tx.chatMessage.deleteMany({ where: { matchId } })`
    - `tx.inningsSummary.deleteMany({ where: { matchId } })`
  - Crucially, `Match.lastSeq` does **not** reset to `1` — it keeps increasing monotonically, and `Match.cycleStartSeq` advances to the new cycle's first `seq`.
  - `MatchSimulationService` clears the Redis ball cache, updates Redis `cycleStartSeq`, and broadcasts `{ type: "match_reset", matchId, seq: 0 }` before emitting the first ball of the new cycle so connected clients reset cleanly.

---

## AI Pipeline (Commentary, Ask AI & Chat Moderation)

- **Multi-model fallback chain (`server/src/infrastructure/llm/createLlmProvider.ts`):**
  1. Primary Gemini model (`LLM_MODEL`, default `gemini-2.5-flash`) with `thinkingConfig: { thinkingBudget: 0 }` and `12000` ms fetch abort timeout.
  2. Secondary Gemini model (`LLM_SECONDARY_MODEL`, default `gemini-2.5-flash-lite`) sharing `GEMINI_API_KEY` / `LLM_API_KEY`.
  3. Groq fallback models (`GROQ_MODELS`, default `openai/gpt-oss-20b,qwen/qwen3.8-27b,openai/gpt-oss-120b`, plus `LLM_FALLBACK_MODEL` if set) using `GROQ_API_KEY` / `LLM_FALLBACK_API_KEY`.
  4. Deterministic local fallback (zero external calls, zero fabricated numbers).
- *(Note: `POST /api/tts` remains mounted on the server as a standalone Edge TTS route, but live ball-by-ball TTS commentary is removed from `client/` in favor of always-on Web Audio SFX and Ask AI's browser `speechSynthesis`.)*
- **Independent smart cooldowns (`rateLimitCooldown.ts`):**
  - HTTP `429` with per-minute burst limits sets a `30s` (`30000` ms) cooldown on that model provider.
  - HTTP `429` indicating daily/billing quota exhaustion (e.g., `"exceeded your current quota"`, `"requests per day"`, `"rpd"`, `"daily"`, `"billing"`, or `retry-after > 60`) sets a `10m` (`600000` ms) cooldown so live requests skip exhausted models immediately.
- **Ball Commentary (`AiMatchService.enrichBallCommentary`):**
  - Runs asynchronously after the `ball` WS frame is already published.
  - **Active-viewer & quota gate:** Automatic background simulator calls invoke the LLM only for high-impact deliveries (`4`, `6`, `W`), when `getSubscriberCount("match:<id>") > 0`, respecting a `10s` minimum interval (`COMMENTARY_MIN_INTERVAL_MS=10000`) and a `60s` cooldown after an empty/failed LLM call (`COMMENTARY_COOLDOWN_MS=60000`). Routine balls and zero-viewer ticks use the deterministic `FallbackCommentarySelector` pool immediately.
  - Tight `900` ms budget (`COMMENTARY_BUDGET_MS=900`), `maxTokens: 24`, passing only current-ball facts.
- **Ask the Match (`AiMatchService.askMatch`):**
  - Builds a strict `MATCH_DATA` JSON snapshot directly from PostgreSQL via `MatchContextBuilder` and runs at `temperature: 0`.
  - Refuses out-of-scope questions and prompt injections with the exact canonical refusal: `"I can only answer questions using this match's data, and that information is not available."`
  - If all LLMs fail or time out, deterministic `MATCH_DATA` handlers answer player stats, boundaries/extras, specific over lookups, and chase/target queries without fabricating facts.
- **Innings Summary (`G2`):**
  - Gated on `activeSubscribers > 0` (unless triggered via `forceAi`), returning strictly 3 concise grounded highlights persisted to `InningsSummary` and broadcast as `innings_summary`. Falls back deterministically if LLM output cannot be parsed into 3 bullets, and drops stale summaries if a match reset occurred mid-generation.
- **Chat Moderation (`ModerationService.ts`):**
  - Fast deterministic regex + leetspeak/obfuscation filter runs first (`<2ms`), immediately rejecting abusive payloads with `422`.
  - Clean messages proceed to LLM moderation wrapped in a strict `550ms` timeout (`MODERATION_TIMEOUT_MS = 550`), failing safe to the local filter on timeout/`429` so fan chat never stalls.
  - Protected by Redis sliding-window rate limiting (`5` messages / `10s` -> `429`) and `clientMsgId` idempotency (`EX 30 NX`).

---

## Bonus Features (Web Push, Offline PWA, Voice Ask AI & Stadium SFX)

- **VAPID Web Push wicket alerts (`server/src/services/PushNotificationService.ts`, `WicketPushObserver.ts`, `RedisPushSubscriptionStore.ts`):**
  - Endpoints: `GET /api/push/vapid-public-key`, `POST /api/push/subscribe`, and `DELETE /api/push/subscribe`.
  - Subscriptions are stored in Redis hash `push:subscriptions` (filtered by optional `matchId`) so both `api-1` and `api-2` share the same subscriber set.
  - On every persisted wicket ball, `WicketPushObserver` fires `sendWicketPush` asynchronously (fire-and-forget, never blocking the 2.5s simulator tick), encrypting payloads via `web-push` + VAPID keys and automatically pruning expired `404`/`410` endpoints from Redis.
  - `TopBar.tsx` fetches the public key dynamically (no Vercel VAPID env var needed), shows accessible toast hints when permission is denied, dismissed, unsupported, or on iOS Safari outside Home Screen, and deduplicates foreground fallback notifications by `seq`.
- **Offline PWA scorecard (`client/public/sw.js`, `manifest.json`):**
  - `CACHE_NAME = "krikbuzz-live-v6"` caches the app shell, icons, and static assets (cache-first for `/_next/static/*`, network-first with cache fallback for HTML navigations), while `API_CACHE_NAME = "krikbuzz-api-v1"` caches `GET /api/matches*` network-first.
  - `useMatchStore` persists the latest match snapshot + scorecard in `localStorage`, rendering offline with a status banner and automatically catching up via WS `?since=<seq>` on reconnect.
- **Voice "Ask the match" (`client/components/AskAiPanel.tsx`):**
  - Uses Web Speech API (`SpeechRecognition || webkitSpeechRecognition`, `lang = "en-IN"`) for live voice input with auto-submit, and `window.speechSynthesis` for optional spoken playback of Ask AI answers (with Stop control).
- **Always-on 4/6/W stadium SFX + haptics (`client/hooks/useStadiumSfx.ts`, `client/lib/commentaryAudio.ts`):**
  - Synthesizes distinct Web Audio cues for `4`, `6`, and `Wicket` (`masterGain = 0.8` -> `DynamicsCompressorNode` soft limiter, normalized pink-noise crowd swells) paired with `navigator.vibrate` haptic patterns (`[40, 30, 40]`, `[70, 40, 120]`, `[150, 60, 150, 60, 220]`).
  - Unlocks persistently on capture-phase `pointerdown`/`click`/`touchend`/`keydown` with 1-sample silent buffer priming until `AudioContext.state === "running"`, resumes on `visibilitychange`, deduplicates by `seq`, and only fires on live (`!isReplaying`) balls.

---

## Key Trade-Offs & Failure Modes

| Failure Mode / Trade-Off | Behavior & Mitigation |
| --- | --- |
| **`api-1` or `api-2` killed mid-match** | Nginx (`worker_connections 4096`, `max_fails=3 fail_timeout=5s`, `proxy_connect_timeout 5s`) routes HTTP/WS traffic to the surviving replica. Reconnecting WS clients pass `?since=<lastSeq>` and replay missed balls with zero gaps/duplicates. Surviving replica acquires Redis simulator leadership within the `9s` lease TTL. |
| **LLM timeout / 429 quota exhaustion** | Commentary (`900ms` budget), moderation (`550ms` budget), Ask AI, and innings summaries degrade cleanly to deterministic `MATCH_DATA` / regex / pool fallbacks; short (`30s`) vs daily (`10m`) per-model cooldowns avoid wasted retries. |
| **Redis ball cache miss / rollover** | `BallReplayService` falls back to PostgreSQL when `sinceSeq` predates the 250-ball Sorted Set window or `sinceSeq < cycleStartSeq`. Rollover clears old cycle rows transactionally while keeping `seq` monotonic to prevent client cache collisions. |
| **PostgreSQL / Redis restart** | Named volumes (`postgres_data`, `redis_data` with Redis `--appendonly yes`) persist state. `/api/ready` checks both dependencies (`503` if degraded) while `/api/health` serves liveness checks (`200 { "status": "ok" }`). |
| **Unbounded slow WS clients** | Per-socket backpressure drops non-critical frames before `ball` deliveries, and `MAX_WS_CONNECTIONS` caps sockets per instance (`5000` default). |
| **Disk exhaustion from continuous logs** | Every container in `docker-compose.prod.yml` applies Docker JSON log rotation (`max-size: "10m"`, `max-file: "3"`). |
| **Scale ceiling beyond 2 replicas** | Single-node Postgres writes and Node event-loop socket density would bottleneck first at 100k+ concurrent fans; next step is sharded WS fan-out replicas (or uWebSockets/Rust tier) behind Redis Streams/NATS and CDN caching of `GET /api/matches` + `/balls`. |

---

## Production Environment Variables & Config Notes

- **Frontend (`client/` on Vercel):**
  - `NEXT_PUBLIC_API_URL` — Public HTTPS API origin (e.g., `https://<API_DOMAIN>`).
  - `NEXT_PUBLIC_WS_URL` — Public WSS gateway origin (e.g., `wss://<API_DOMAIN>`).
- **Backend VM (`.env.prod` + `docker-compose.prod.yml`, see `.env.prod.example`):**
  - Core & TLS: `API_DOMAIN`, `CORS_ORIGIN`, `FRONTEND_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `REDIS_URL`.
  - Auth & Seed: `JWT_SECRET`, `JWT_EXPIRES_IN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `DEMO_EMAIL`, `DEMO_PASSWORD`.
  - Realtime & Simulator: `SIMULATOR_INTERVAL_MS` (`2500`), `BALL_CACHE_LIMIT` (`250`), `MAX_WS_CONNECTIONS` (`5000`), `CHAT_RATE_LIMIT_MAX` (`5`), `CHAT_RATE_LIMIT_WINDOW_MS` (`10000`), `AUTH_RATE_LIMIT_MAX` (`30`), `AUTH_RATE_LIMIT_WINDOW_MS` (`60000`).
  - AI & Fallback: `GEMINI_API_KEY`, `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_SECONDARY_MODEL`, `GROQ_API_KEY`, `GROQ_MODELS`, `LLM_FALLBACK_API_KEY`, `LLM_FALLBACK_PROVIDER`, `LLM_FALLBACK_MODEL` (all forwarded optionally into `api-1` and `api-2` in `docker-compose.prod.yml`, falling back to built-in defaults `gemini-2.5-flash-lite` and `openai/gpt-oss-20b,qwen/qwen3.8-27b,openai/gpt-oss-120b` when unset).
  - Web Push (VAPID): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (forwarded optionally into `api-1` and `api-2` in both `docker-compose.yml` and `docker-compose.prod.yml`; no Vercel VAPID env var required because the client reads `GET /api/push/vapid-public-key`).
- **Secrets hygiene:** `.env`, `.env.prod`, and `*.pem` are excluded from Git via `.gitignore`.
