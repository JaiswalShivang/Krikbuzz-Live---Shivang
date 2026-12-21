import { performance } from "node:perf_hooks";
import { WebSocket } from "ws";

interface CliOptions {
  readonly url: string;
  readonly clientCount: number;
  readonly disconnectCount: number;
  readonly targetBalls: number;
  readonly offlineMs: number;
}

interface WsMessage {
  readonly type: string;
  readonly seq?: number;
  readonly payload?: {
    readonly replayedCount?: number;
  };
}

interface ClientHandle {
  readonly id: number;
  ws: WebSocket;
  lastSeq: number;
  replayedReady: boolean;
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  let url = "ws://localhost:8080/ws?matchId=demo&since=0";
  let clientCount = 50;
  let disconnectCount = 10;
  let targetBalls = 3;
  let offlineMs = 7000;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--url" && next) {
      url = next;
      i += 1;
    } else if (arg === "--clients" && next) {
      clientCount = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--disconnect" && next) {
      disconnectCount = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--balls" && next) {
      targetBalls = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--offline-ms" && next) {
      offlineMs = Number.parseInt(next, 10);
      i += 1;
    }
  }

  return {
    url,
    clientCount,
    disconnectCount: Math.min(disconnectCount, clientCount),
    targetBalls,
    offlineMs,
  };
}

function buildUrlWithSince(rawUrl: string, since: number): string {
  const parsed = new URL(rawUrl);
  parsed.searchParams.set("since", String(since));
  return parsed.toString();
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1,
  );
  return sorted[index] ?? 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchInitialLastSeq(rawUrl: string): Promise<number> {
  const wsUrl = new URL(rawUrl);
  const sinceParam = wsUrl.searchParams.get("since");
  const initialSince = sinceParam && /^\d+$/.test(sinceParam)
    ? Number.parseInt(sinceParam, 10)
    : 0;

  return new Promise<number>((resolve, reject) => {
    const probe = new WebSocket(buildUrlWithSince(rawUrl, initialSince));
    let maxSeq = initialSince;
    const timer = setTimeout(() => {
      probe.terminate();
      reject(new Error("Timed out probing initial match sequence"));
    }, 10000);

    probe.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as WsMessage;
      if (msg.type === "ball" && typeof msg.seq === "number") {
        maxSeq = Math.max(maxSeq, msg.seq);
      } else if (msg.type === "replay_complete") {
        clearTimeout(timer);
        probe.close();
        resolve(maxSeq);
      }
    });
    probe.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function openClient(
  id: number,
  url: string,
  since: number,
  onBall: (client: ClientHandle, seq: number, receivedAt: number) => void,
  onReset: (client: ClientHandle) => void,
): Promise<ClientHandle> {
  return new Promise<ClientHandle>((resolve, reject) => {
    const ws = new WebSocket(buildUrlWithSince(url, since));
    const handle: ClientHandle = {
      id,
      ws,
      lastSeq: since,
      replayedReady: false,
    };
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Client ${id} timed out waiting for replay_complete`));
    }, 15000);

    ws.on("message", (raw) => {
      const now = performance.now();
      const msg = JSON.parse(raw.toString()) as WsMessage;
      if (msg.type === "match_reset") {
        handle.lastSeq = 0;
        onReset(handle);
        return;
      }
      if (msg.type === "ball" && typeof msg.seq === "number") {
        handle.lastSeq = msg.seq;
        onBall(handle, msg.seq, now);
        return;
      }
      if (msg.type === "replay_complete") {
        handle.replayedReady = true;
        clearTimeout(timer);
        resolve(handle);
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function run(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const startSeq = await fetchInitialLastSeq(options.url);

  const arrivalsBySeq = new Map<number, Map<number, number>>();
  let resetSeen = false;

  const clients = await Promise.all(
    Array.from({ length: options.clientCount }, (_, idx) =>
      openClient(
        idx,
        options.url,
        startSeq,
        (client, seq, receivedAt) => {
          if (!client.replayedReady) {
            return;
          }
          let map = arrivalsBySeq.get(seq);
          if (!map) {
            map = new Map<number, number>();
            arrivalsBySeq.set(seq, map);
          }
          if (!map.has(client.id)) {
            map.set(client.id, receivedAt);
          }
        },
        () => {
          resetSeen = true;
          arrivalsBySeq.clear();
        },
      ),
    ),
  );

  const completedSeqs: number[] = [];
  const phaseADeadline = Date.now() + 45000;

  while (completedSeqs.length < options.targetBalls && Date.now() < phaseADeadline) {
    if (resetSeen) {
      resetSeen = false;
      completedSeqs.length = 0;
    }
    for (const [seq, arrivals] of arrivalsBySeq.entries()) {
      if (
        arrivals.size === options.clientCount &&
        !completedSeqs.includes(seq)
      ) {
        completedSeqs.push(seq);
      }
    }
    if (completedSeqs.length >= options.targetBalls) {
      break;
    }
    await sleep(100);
  }

  if (completedSeqs.length < options.targetBalls) {
    for (const client of clients) {
      client.ws.close();
    }
    throw new Error(
      `Only captured ${completedSeqs.length}/${options.targetBalls} complete live balls within timeout`,
    );
  }

  const testedSeqs = [...completedSeqs].sort((a, b) => a - b).slice(0, options.targetBalls);
  const fanOutDeltas: number[] = [];

  for (const seq of testedSeqs) {
    const arrivals = Array.from(arrivalsBySeq.get(seq)!.values()).sort((a, b) => a - b);
    const first = arrivals[0]!;
    for (const ts of arrivals) {
      fanOutDeltas.push(ts - first);
    }
  }

  const minMs = Math.min(...fanOutDeltas);
  const maxMs = Math.max(...fanOutDeltas);
  const avgMs =
    fanOutDeltas.reduce((sum, val) => sum + val, 0) / fanOutDeltas.length;
  const p95Ms = percentile(fanOutDeltas, 95);

  const targets = clients.slice(0, options.disconnectCount);
  const savedSeqByClient = new Map<number, number>();
  for (const client of targets) {
    savedSeqByClient.set(client.id, client.lastSeq);
    client.ws.close();
  }

  await sleep(options.offlineMs);

  let reconnectGaps = 0;
  let duplicates = 0;
  const reconnectedHandles: ClientHandle[] = [];

  await Promise.all(
    targets.map(async (oldClient) => {
      const since = savedSeqByClient.get(oldClient.id) ?? 0;
      const receivedSeqs: number[] = [];
      let resetDuringReplay = false;

      const handle = await openClient(
        oldClient.id,
        options.url,
        since,
        (_client, seq) => {
          receivedSeqs.push(seq);
        },
        () => {
          resetDuringReplay = true;
          receivedSeqs.length = 0;
        },
      );

      reconnectedHandles.push(handle);

      if (resetDuringReplay || receivedSeqs.length === 0) {
        if (!resetDuringReplay && receivedSeqs.length === 0) {
          reconnectGaps += 1;
        }
        return;
      }

      const seen = new Set<number>();
      let expected = since + 1;
      for (const seq of receivedSeqs) {
        if (seen.has(seq)) {
          duplicates += 1;
          continue;
        }
        seen.add(seq);
        if (seq !== expected) {
          reconnectGaps += Math.abs(seq - expected);
        }
        expected = seq + 1;
      }
    }),
  );

  for (const client of clients.slice(options.disconnectCount)) {
    client.ws.close();
  }
  for (const handle of reconnectedHandles) {
    handle.ws.close();
  }

  const fanOutPass = p95Ms < 1000;
  const replayPass = reconnectGaps === 0 && duplicates === 0;
  const overallPass = fanOutPass && replayPass;

  const rows: ReadonlyArray<[string, string]> = [
    ["Target URL", options.url],
    ["Clients Connected", String(options.clientCount)],
    ["Balls Tested", `${testedSeqs.length} (SEQ #${testedSeqs[0]}-#${testedSeqs.at(-1)})`],
    ["Fan-out Min (ms)", minMs.toFixed(2)],
    ["Fan-out Avg (ms)", avgMs.toFixed(2)],
    ["Fan-out P95 (ms)", `${p95Ms.toFixed(2)} (target < 1000)`],
    ["Fan-out Max (ms)", maxMs.toFixed(2)],
    ["Disconnected Clients", `${options.disconnectCount} (${options.offlineMs}ms offline)`],
    ["Reconnect Gaps", String(reconnectGaps)],
    ["Duplicates", String(duplicates)],
    ["Status", overallPass ? "PASS" : "FAIL"],
  ];

  const keyWidth = Math.max(...rows.map(([k]) => k.length));
  const valWidth = Math.max(...rows.map(([, v]) => v.length));
  const line = `+${"-".repeat(keyWidth + 2)}+${"-".repeat(valWidth + 2)}+`;

  console.log("");
  console.log("Krikbuzz Live - WebSocket Load & Replay Benchmark");
  console.log(line);
  for (const [k, v] of rows) {
    console.log(`| ${k.padEnd(keyWidth)} | ${v.padEnd(valWidth)} |`);
  }
  console.log(line);
  console.log("");

  process.exit(overallPass ? 0 : 1);
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? err.stack ?? err.message : String(err);
  console.error(message);
  process.exit(1);
});
