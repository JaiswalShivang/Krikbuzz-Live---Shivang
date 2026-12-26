import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import type { WebSocket as WsClient } from "../../server/node_modules/@types/ws/index.js";

const require = createRequire(import.meta.url);
const { WebSocket } = require("../../server/node_modules/ws") as {
  WebSocket: new (url: string) => WsClient;
};
import {
  apiJson,
  assert,
  buildWsUrl,
  sleep,
  type CertifyConfig,
  type PhaseResult,
} from "./config.js";

interface FailoverEnvelope {
  readonly type: string;
  readonly seq?: number;
  readonly instanceId?: string;
}

interface ManagedClient {
  readonly id: number;
  instanceId: string;
  lastSeq: number;
  gaps: number;
  duplicates: number;
  reconnected: boolean;
  ws: WsClient;
}

function connectManaged(
  baseUrl: string,
  id: number,
  since: number,
  onReconnect?: (instanceId: string) => void,
): Promise<ManagedClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(buildWsUrl(baseUrl, since));
    const client: ManagedClient = {
      id,
      instanceId: "unknown",
      lastSeq: since,
      gaps: 0,
      duplicates: 0,
      reconnected: false,
      ws,
    };

    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Failover client #${id} timed out`));
    }, 10000);

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as FailoverEnvelope;
      if (msg.type === "connected" && msg.instanceId) {
        client.instanceId = msg.instanceId;
        onReconnect?.(msg.instanceId);
        return;
      }
      if (msg.type === "match_reset") {
        client.lastSeq = 0;
        return;
      }
      if (msg.type === "ball" && typeof msg.seq === "number") {
        if (msg.seq <= client.lastSeq) {
          client.duplicates += 1;
        } else if (client.lastSeq > 0 && msg.seq > client.lastSeq + 1) {
          client.gaps += msg.seq - client.lastSeq - 1;
        }
        client.lastSeq = msg.seq;
      }
      if (msg.type === "replay_complete") {
        clearTimeout(timer);
        resolve(client);
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function runPhaseGFailoverChaos(
  config: CertifyConfig,
): Promise<PhaseResult> {
  if (!config.isLocal) {
    return {
      id: "PHASE G",
      name: "G1 Multi-Instance Failover Chaos",
      status: "SKIP",
      durationMs: 0,
      summary: "Skipped gracefully (remote API_URL target)",
      metrics: { skipped: "remote" },
      details: ["Docker container chaos test runs only against local Docker Compose"],
    };
  }

  const startedAt = Date.now();
  const details: string[] = [];

  const clients = await Promise.all(
    Array.from({ length: 60 }, (_, idx) => connectManaged(config.wsUrl, idx + 1, 0)),
  );
  const initialDist = new Map<string, number>();
  for (const c of clients) {
    initialDist.set(c.instanceId, (initialDist.get(c.instanceId) ?? 0) + 1);
  }
  const distSummary = Array.from(initialDist.entries())
    .map(([k, v]) => `${k}:${v}`)
    .join(", ");
  details.push(`Initial 60 WS clients distributed: ${distSummary}`);

  const affected = clients.filter((c) => c.instanceId === "api-2");
  const savedSeq = new Map<number, number>();
  for (const c of affected) {
    savedSeq.set(c.id, c.lastSeq);
  }

  execSync("docker compose stop api-2", { stdio: "ignore" });
  details.push(`Stopped api-2 (${affected.length} clients forced to failover)`);
  const survivors: ManagedClient[] = [];
  let gaps = 0;
  let duplicates = 0;
  let api2Healthy = false;

  try {
    await sleep(4500);

    for (const old of affected) {
      const since = savedSeq.get(old.id) ?? 0;
      const recovered = await connectManaged(config.wsUrl, old.id, since);
      assert(
        recovered.instanceId === "api-1",
        `Expected failover client to land on api-1, got ${recovered.instanceId}`,
      );
      gaps += recovered.gaps;
      duplicates += recovered.duplicates;
      survivors.push(recovered);
    }
    details.push(`All ${survivors.length} api-2 clients failed over to api-1: gaps=${gaps} dups=${duplicates}`);
    assert(gaps === 0 && duplicates === 0, `Failover lost or duplicated balls: gaps=${gaps} dups=${duplicates}`);
  } finally {
    execSync("docker compose start api-2", { stdio: "ignore" });
    for (let i = 0; i < 20; i += 1) {
      await sleep(1000);
      try {
        const res = await apiJson<{ status: string }>(config.apiUrl, "/api/health");
        if (res.status === 200 && res.headers.get("x-instance-id") === "api-2") {
          api2Healthy = true;
          break;
        }
      } catch {
        continue;
      }
    }
    for (const c of clients) {
      try {
        c.ws.close(1000, "done");
      } catch {
        c.ws.terminate();
      }
    }
    for (const c of survivors) {
      try {
        c.ws.close(1000, "done");
      } catch {
        c.ws.terminate();
      }
    }
  }

  assert(api2Healthy, "api-2 did not recover to HTTP 200 after restart");
  details.push("api-2 restored and serving HTTP 200 through Nginx");

  const beforeApi1Kill = await apiJson<{ balls: Array<{ seq: number }> }>(
    config.apiUrl,
    "/api/matches/demo/balls?since=0",
  );
  const seqBeforeKill = beforeApi1Kill.data.balls.at(-1)?.seq ?? 0;

  const leaderListener = await connectManaged(config.wsUrl, 999, seqBeforeKill);
  execSync("docker compose stop api-1", { stdio: "ignore" });
  details.push(`Stopped api-1 at seq=${seqBeforeKill} to verify Redis leader handoff to api-2`);

  let handoffBalls: number[] = [];
  try {
    const handoffDeadline = Date.now() + 12000;
    let cursor = seqBeforeKill;
    while (Date.now() < handoffDeadline && handoffBalls.length < 2) {
      await sleep(1000);
      const bRes = await apiJson<{
        balls: Array<{
          seq: number;
          innings: number;
          over: number;
          ballInOver: number;
        }>;
      }>(config.apiUrl, `/api/matches/demo/balls?since=${cursor}`);
      for (const b of bRes.data.balls) {
        if (b.seq > cursor) {
          const isCleanRolloverStart =
            b.innings === 1 &&
            b.over === 0 &&
            b.ballInOver <= 1 &&
            bRes.data.balls[0]?.seq === b.seq;
          if (b.seq !== cursor + 1 && cursor > 0 && !isCleanRolloverStart) {
            throw new Error(`Leader handoff seq gap: ${cursor} -> ${b.seq}`);
          }
          cursor = b.seq;
          handoffBalls.push(b.seq);
        }
      }
    }
    assert(
      handoffBalls.length >= 2,
      `api-2 did not emit 2 new balls within 12s after api-1 stop (got ${handoffBalls.length})`,
    );
    details.push(
      `api-2 acquired simulator leadership and emitted seq [${handoffBalls.join(", ")}] with 0 gaps`,
    );
  } finally {
    try {
      leaderListener.ws.close(1000, "done");
    } catch {
      leaderListener.ws.terminate();
    }
    execSync("docker compose start api-1", { stdio: "ignore" });
    let api1Healthy = false;
    for (let i = 0; i < 20; i += 1) {
      await sleep(1000);
      try {
        const res = await apiJson<{ status: string }>(config.apiUrl, "/api/health");
        if (res.status === 200 && res.headers.get("x-instance-id") === "api-1") {
          api1Healthy = true;
          break;
        }
      } catch {
        continue;
      }
    }
    assert(api1Healthy, "api-1 did not recover to HTTP 200 after restart");
    details.push("api-1 restored and serving HTTP 200 through Nginx");
  }

  return {
    id: "PHASE G",
    name: "G1 Multi-Instance Failover Chaos",
    status: "PASS",
    durationMs: Date.now() - startedAt,
    summary: `60 clients (${distSummary}) survived api-2 kill + api-2 took simulator leadership on api-1 stop (0 gaps, 0 dups)`,
    metrics: {
      initialDistribution: distSummary,
      failedOverClients: survivors.length,
      failoverGaps: gaps,
      failoverDups: duplicates,
      leaderHandoffSeqs: handoffBalls.join(","),
      api2Restored: "200 OK",
      api1Restored: "200 OK",
    },
    details,
  };
}
