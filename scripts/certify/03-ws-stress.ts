import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import type { WebSocket as WsClient } from "../../server/node_modules/@types/ws/index.js";

const require = createRequire(import.meta.url);
const { WebSocket } = require("../../server/node_modules/ws") as {
  WebSocket: new (url: string) => WsClient;
};
import {
  assert,
  buildWsUrl,
  percentile,
  sleep,
  type CertifyConfig,
  type PhaseResult,
} from "./config.js";

interface Envelope {
  readonly type: string;
  readonly seq?: number;
  readonly instanceId?: string;
}

interface StressClient {
  readonly id: number;
  ws: WsClient;
  lastSeq: number;
  replayDone: boolean;
  liveSeqs: number[];
  duplicates: number;
  gaps: number;
}

function openClient(
  url: string,
  id: number,
  onLiveBall: (client: StressClient, seq: number) => void,
): Promise<StressClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const client: StressClient = {
      id,
      ws,
      lastSeq: 0,
      replayDone: false,
      liveSeqs: [],
      duplicates: 0,
      gaps: 0,
    };

    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`WS client #${id} timed out connecting`));
    }, 10000);

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as Envelope;
      if (msg.type === "match_reset") {
        client.lastSeq = 0;
        client.liveSeqs = [];
        return;
      }
      if (msg.type === "replay_complete") {
        client.replayDone = true;
        clearTimeout(timer);
        resolve(client);
        return;
      }
      if (msg.type === "ball" && typeof msg.seq === "number") {
        if (!client.replayDone) {
          if (msg.seq <= client.lastSeq) {
            client.duplicates += 1;
          } else if (client.lastSeq > 0 && msg.seq > client.lastSeq + 1) {
            client.gaps += 1;
          }
          client.lastSeq = msg.seq;
        } else {
          if (msg.seq <= client.lastSeq) {
            client.duplicates += 1;
            return;
          }
          if (client.lastSeq > 0 && msg.seq > client.lastSeq + 1) {
            client.gaps += msg.seq - client.lastSeq - 1;
          }
          client.lastSeq = msg.seq;
          client.liveSeqs.push(msg.seq);
          onLiveBall(client, msg.seq);
        }
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function runRampStep(
  config: CertifyConfig,
  targetClients: number,
  holdMs: number,
): Promise<{
  p50: number;
  p95: number;
  p99: number;
  max: number;
  ballsObserved: number;
  duplicates: number;
  gaps: number;
  clients: StressClient[];
}> {
  const firstSeenBySeq = new Map<number, number>();
  const spreads: number[] = [];
  const countsBySeq = new Map<number, number>();

  const onLiveBall = (_client: StressClient, seq: number) => {
    const now = performance.now();
    const first = firstSeenBySeq.get(seq);
    if (first === undefined) {
      firstSeenBySeq.set(seq, now);
      spreads.push(0);
    } else {
      spreads.push(now - first);
    }
    countsBySeq.set(seq, (countsBySeq.get(seq) ?? 0) + 1);
  };

  const url = buildWsUrl(config.wsUrl, 0);
  const batchSize = 50;
  const clients: StressClient[] = [];

  for (let start = 0; start < targetClients; start += batchSize) {
    const size = Math.min(batchSize, targetClients - start);
    const batch = await Promise.all(
      Array.from({ length: size }, (_, idx) =>
        openClient(url, start + idx + 1, onLiveBall),
      ),
    );
    clients.push(...batch);
  }

  await sleep(holdMs);

  let duplicates = 0;
  let gaps = 0;
  for (const c of clients) {
    duplicates += c.duplicates;
    gaps += c.gaps;
  }

  return {
    p50: percentile(spreads, 50),
    p95: percentile(spreads, 95),
    p99: percentile(spreads, 99),
    max: spreads.length > 0 ? Math.max(...spreads) : 0,
    ballsObserved: firstSeenBySeq.size,
    duplicates,
    gaps,
    clients,
  };
}

function closeAll(clients: readonly StressClient[]): void {
  for (const c of clients) {
    try {
      c.ws.close(1000, "done");
    } catch {
      c.ws.terminate();
    }
  }
}

export async function runPhaseCWsStress(
  config: CertifyConfig,
): Promise<PhaseResult> {
  const startedAt = Date.now();
  const details: string[] = [];

  const step50 = await runRampStep(config, 50, 20000);
  details.push(
    `50 clients: balls=${step50.ballsObserved} P50=${step50.p50.toFixed(1)}ms P95=${step50.p95.toFixed(1)}ms P99=${step50.p99.toFixed(1)}ms Max=${step50.max.toFixed(1)}ms gaps=${step50.gaps} dups=${step50.duplicates}`,
  );
  assert(step50.ballsObserved >= 5, `50-client observed only ${step50.ballsObserved} balls (need >= 5)`);
  assert(step50.p95 < 1000, `50-client P95 exceeded 1000ms: ${step50.p95.toFixed(1)}ms`);
  assert(step50.gaps === 0 && step50.duplicates === 0, `50-client integrity failed: gaps=${step50.gaps} dups=${step50.duplicates}`);
  closeAll(step50.clients);

  const step150 = await runRampStep(config, 150, 20000);
  details.push(
    `150 clients: balls=${step150.ballsObserved} P50=${step150.p50.toFixed(1)}ms P95=${step150.p95.toFixed(1)}ms P99=${step150.p99.toFixed(1)}ms Max=${step150.max.toFixed(1)}ms gaps=${step150.gaps} dups=${step150.duplicates}`,
  );
  assert(step150.p95 < 1000, `150-client P95 exceeded 1000ms: ${step150.p95.toFixed(1)}ms`);
  assert(step150.gaps === 0 && step150.duplicates === 0, `150-client integrity failed: gaps=${step150.gaps} dups=${step150.duplicates}`);

  const shockTargets = step150.clients.slice(0, 75);
  const savedSeqs = shockTargets.map((c) => c.lastSeq);
  for (const c of shockTargets) {
    c.ws.terminate();
  }
  await sleep(8000);

  let stormGaps = 0;
  let stormDups = 0;
  const reconnected = await Promise.all(
    shockTargets.map((old, idx) =>
      new Promise<StressClient>((resolve, reject) => {
        const expectedMin = savedSeqs[idx]!;
        let cursor = expectedMin;
        let dups = 0;
        let gaps = 0;
        const ws = new WebSocket(buildWsUrl(config.wsUrl, expectedMin));
        const timer = setTimeout(() => {
          ws.terminate();
          reject(new Error(`Reconnect storm client #${old.id} timed out`));
        }, 10000);

        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString()) as Envelope;
          if (msg.type === "match_reset") {
            cursor = 0;
            return;
          }
          if (msg.type === "ball" && typeof msg.seq === "number") {
            if (msg.seq <= cursor) {
              dups += 1;
            } else if (cursor > 0 && msg.seq > cursor + 1) {
              gaps += msg.seq - cursor - 1;
            }
            cursor = msg.seq;
          }
          if (msg.type === "replay_complete") {
            clearTimeout(timer);
            resolve({
              id: old.id,
              ws,
              lastSeq: cursor,
              replayDone: true,
              liveSeqs: [],
              duplicates: dups,
              gaps,
            });
          }
        });

        ws.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      }),
    ),
  );

  for (const c of reconnected) {
    stormGaps += c.gaps;
    stormDups += c.duplicates;
  }
  details.push(`Reconnect storm (75/150 offline 8s, simultaneous reconnect): gaps=${stormGaps} dups=${stormDups}`);
  assert(stormGaps === 0 && stormDups === 0, `Reconnect storm failed: gaps=${stormGaps} dups=${stormDups}`);
  closeAll(step150.clients.slice(75));
  closeAll(reconnected);
  await sleep(1000);

  const step300 = await runRampStep(config, 300, 25000);
  details.push(
    `300 clients: balls=${step300.ballsObserved} P50=${step300.p50.toFixed(1)}ms P95=${step300.p95.toFixed(1)}ms P99=${step300.p99.toFixed(1)}ms Max=${step300.max.toFixed(1)}ms gaps=${step300.gaps} dups=${step300.duplicates}`,
  );
  assert(step300.p95 < 1000, `300-client P95 exceeded 1000ms: ${step300.p95.toFixed(1)}ms`);
  assert(step300.gaps === 0 && step300.duplicates === 0, `300-client integrity failed: gaps=${step300.gaps} dups=${step300.duplicates}`);
  closeAll(step300.clients);

  return {
    id: "PHASE C",
    name: "Heavy Staircase WS Stress & Reconnect Storm",
    status: "PASS",
    durationMs: Date.now() - startedAt,
    summary: `50 / 150 / 300 clients + 75-client reconnect shock all passed with 0 gaps & 0 dups`,
    metrics: {
      "50_P95_ms": Number(step50.p95.toFixed(1)),
      "150_P95_ms": Number(step150.p95.toFixed(1)),
      "300_P50_ms": Number(step300.p50.toFixed(1)),
      "300_P95_ms": Number(step300.p95.toFixed(1)),
      "300_P99_ms": Number(step300.p99.toFixed(1)),
      "300_Max_ms": Number(step300.max.toFixed(1)),
      stormGaps,
      stormDups,
    },
    details,
  };
}
