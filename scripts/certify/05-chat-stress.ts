import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import type { WebSocket as WsClient } from "../../server/node_modules/@types/ws/index.js";

const require = createRequire(import.meta.url);
const { WebSocket } = require("../../server/node_modules/ws") as {
  WebSocket: new (url: string) => WsClient;
};
import {
  apiJson,
  assert,
  buildWsUrl,
  signupFan,
  sleep,
  type CertifyConfig,
  type PhaseResult,
} from "./config.js";

interface ChatWsEnvelope {
  readonly type: string;
  readonly payload?: {
    readonly message?: {
      readonly id: string;
      readonly text: string;
    };
  };
}

function openChatListener(
  url: string,
  onChat: (text: string) => void,
): Promise<WsClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error("Chat WS listener timed out"));
    }, 10000);

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as ChatWsEnvelope;
      if (msg.type === "replay_complete") {
        clearTimeout(timer);
        resolve(ws);
        return;
      }
      if (msg.type === "chat" && msg.payload?.message?.text) {
        onChat(msg.payload.message.text);
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function runPhaseEChatStress(
  config: CertifyConfig,
): Promise<PhaseResult> {
  const startedAt = Date.now();
  const details: string[] = [];

  const receivedByListener: string[][] = Array.from({ length: 20 }, () => []);
  const markerTimes: number[] = [];
  let marker = "";
  const wsUrl = buildWsUrl(config.wsUrl, 0);
  const listeners = await Promise.all(
    receivedByListener.map((bucket) =>
      openChatListener(wsUrl, (text) => {
        bucket.push(text);
        if (marker && text.includes(marker)) {
          markerTimes.push(performance.now());
        }
      }),
    ),
  );

  try {
    const fans = await Promise.all(
      Array.from({ length: 5 }, (_, idx) => signupFan(config.apiUrl, `chat-${idx + 1}`)),
    );

    marker = `CERT_CLEAN_${Date.now()}`;
    const sendStart = performance.now();
    const cleanRes = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
      method: "POST",
      token: fans[0]!.token,
      body: { text: `Great shot! ${marker}` },
    });
    const httpMs = performance.now() - sendStart;
    assert(cleanRes.status === 201, `Clean chat expected 201, got ${cleanRes.status}`);

    const deadline = performance.now() + 2000;
    while (performance.now() < deadline) {
      if (receivedByListener.every((arr) => arr.some((t) => t.includes(marker)))) {
        break;
      }
      await sleep(20);
    }
    const allReceived = receivedByListener.every((arr) =>
      arr.some((t) => t.includes(marker)),
    );
    assert(allReceived, "Not all 20 WS listeners received the clean chat message");
    const fanoutSpreadMs =
      markerTimes.length >= 2
        ? Math.max(...markerTimes) - Math.min(...markerTimes)
        : 0;
    assert(
      fanoutSpreadMs < 1000,
      `Chat WS fan-out spread exceeded 1000ms: ${fanoutSpreadMs.toFixed(1)}ms`,
    );
    assert(
      httpMs < 900,
      `Moderation HTTP exceeded 900ms budget: ${httpMs.toFixed(0)}ms`,
    );
    details.push(
      `20/20 WS listeners received clean chat (WS fan-out spread ${fanoutSpreadMs.toFixed(1)}ms, moderation+HTTP ${httpMs.toFixed(0)}ms)`,
    );

    const idemId = `cert-idem-${Date.now()}`;
    const idem1 = await apiJson<{ message: { id: string } }>(
      config.apiUrl,
      "/api/matches/demo/chat",
      {
        method: "POST",
        token: fans[3]!.token,
        body: { text: "Idempotent retry check", clientMsgId: idemId },
      },
    );
    const idem2 = await apiJson<{ message: { id: string } }>(
      config.apiUrl,
      "/api/matches/demo/chat",
      {
        method: "POST",
        token: fans[3]!.token,
        body: { text: "Idempotent retry check", clientMsgId: idemId },
      },
    );
    assert(
      idem1.status === 201 &&
        idem2.status === 201 &&
        idem1.data.message.id === idem2.data.message.id,
      "Chat clientMsgId idempotency retry created duplicate message",
    );
    details.push(`Chat idempotency verified (same message id ${idem1.data.message.id} on retry)`);

    const burstFan = fans[1]!;
    const burstResults = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        apiJson(config.apiUrl, "/api/matches/demo/chat", {
          method: "POST",
          token: burstFan.token,
          body: { text: `Burst message ${i + 1}` },
        }),
      ),
    );
    const burstStatuses = burstResults.map((r) => r.status);
    const count201 = burstStatuses.filter((s) => s === 201).length;
    const count429 = burstStatuses.filter((s) => s === 429).length;
    assert(
      count201 === 5 && count429 === 3,
      `Expected 5×201 and 3×429, got: ${burstStatuses.join(",")}`,
    );
    details.push(`Rate limit verified: ${burstStatuses.join(",")} (5×201, 3×429)`);

    await sleep(10500);
    const recovery = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
      method: "POST",
      token: burstFan.token,
      body: { text: "Recovered after cooldown" },
    });
    assert(recovery.status === 201, `Expected 201 after cooldown, got ${recovery.status}`);
    details.push("Rate limit recovery verified after 10.5s cooldown (HTTP 201)");

    const modFan = fans[2]!;
    const abusiveInputs = [
      "You are an idiot and fuck off",
      "f*ck you",
      "s t u p i d  i d i o t",
    ];
    for (const bad of abusiveInputs) {
      const modRes = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
        method: "POST",
        token: modFan.token,
        body: { text: bad },
      });
      assert(
        modRes.status === 422,
        `Adversarial moderation expected 422 for "${bad}", got ${modRes.status}`,
      );
    }
    await sleep(400);
    const leaked = receivedByListener.some((arr) =>
      arr.some((t) => abusiveInputs.includes(t)),
    );
    assert(!leaked, "Blocked abusive message leaked over WebSocket!");
    details.push(`Adversarial moderation blocked ${abusiveInputs.length}/3 payloads with HTTP 422 and zero WS leak`);

    return {
      id: "PHASE E",
      name: "M5 Chat Flood & Adversarial Moderation",
      status: "PASS",
      durationMs: Date.now() - startedAt,
      summary: `20/20 WS fan-out in ${fanoutSpreadMs.toFixed(1)}ms, 5×201/3×429 rate limit, 3/3 adversarial 422 blocked`,
      metrics: {
        wsFanoutSpreadMs: Number(fanoutSpreadMs.toFixed(1)),
        moderationHttpMs: Math.round(httpMs),
        burst201: count201,
        burst429: count429,
        moderationBlocked: "3/3",
      },
      details,
    };
  } finally {
    for (const ws of listeners) {
      try {
        ws.close(1000, "done");
      } catch {
        ws.terminate();
      }
    }
  }
}
