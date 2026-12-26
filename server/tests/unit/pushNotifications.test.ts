import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { ILogger } from "../../src/core/interfaces/ILogger.js";
import { PushController } from "../../src/http/controllers/PushController.js";
import { createPushRouter } from "../../src/http/routes/pushRouter.js";
import type {
  IPushSubscriptionStore,
  StoredPushSubscription,
} from "../../src/infrastructure/RedisPushSubscriptionStore.js";
import { PushNotificationService } from "../../src/services/PushNotificationService.js";

class InMemoryPushStore implements IPushSubscriptionStore {
  private readonly items = new Map<string, StoredPushSubscription>();

  async save(sub: StoredPushSubscription): Promise<void> {
    this.items.set(sub.endpoint, sub);
  }

  async remove(endpoint: string): Promise<void> {
    this.items.delete(endpoint);
  }

  async listByMatch(
    matchId: string,
  ): Promise<readonly StoredPushSubscription[]> {
    return Array.from(this.items.values()).filter(
      (sub) => !sub.matchId || sub.matchId === matchId,
    );
  }

  size(): number {
    return this.items.size;
  }
}

class SilentLogger implements ILogger {
  info(): void {}
  warn(): void {}
  error(): void {}
}

describe("PushNotificationService and push routes", () => {
  const pubKey =
    "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
  const privKey = "UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls";

  it("exposes vapid key, subscribes, and unsubscribes", async () => {
    const store = new InMemoryPushStore();
    const service = new PushNotificationService({
      publicKey: pubKey,
      privateKey: privKey,
      subject: "mailto:admin@krikbuzz.live",
      store,
      logger: new SilentLogger(),
      sender: vi.fn(async () => ({})),
    });

    const app = express();
    app.use(express.json());
    app.use("/api/push", createPushRouter(new PushController(service)));

    const keyRes = await request(app).get("/api/push/vapid-public-key");
    expect(keyRes.status).toBe(200);
    expect(keyRes.body).toEqual({ enabled: true, publicKey: pubKey });

    const subPayload = {
      endpoint: "https://push.example.com/sub-1",
      keys: { p256dh: "p256dh-key", auth: "auth-key" },
      matchId: "demo",
    };

    const subRes = await request(app).post("/api/push/subscribe").send(subPayload);
    expect(subRes.status).toBe(201);
    expect(store.size()).toBe(1);

    const delRes = await request(app)
      .delete("/api/push/subscribe")
      .send({ endpoint: subPayload.endpoint });
    expect(delRes.status).toBe(200);
    expect(store.size()).toBe(0);
  });

  it("delivers wicket push payloads and removes expired 410/404 endpoints", async () => {
    const store = new InMemoryPushStore();
    const validSub: StoredPushSubscription = {
      endpoint: "https://push.example.com/valid",
      keys: { p256dh: "k1", auth: "a1" },
      matchId: "demo",
    };
    const expiredSub: StoredPushSubscription = {
      endpoint: "https://push.example.com/expired",
      keys: { p256dh: "k2", auth: "a2" },
      matchId: "demo",
    };
    await store.save(validSub);
    await store.save(expiredSub);

    const sender = vi.fn(async (sub: StoredPushSubscription) => {
      if (sub.endpoint.includes("expired")) {
        throw Object.assign(new Error("Gone"), { statusCode: 410 });
      }
      return {};
    });

    const service = new PushNotificationService({
      publicKey: pubKey,
      privateKey: privKey,
      subject: "mailto:admin@krikbuzz.live",
      store,
      logger: new SilentLogger(),
      sender,
    });

    const sent = await service.sendWicketPush({
      title: "WICKET — Krikbuzz Live",
      body: "1.2 R. Sharma (BOWLED) b M. Starc · IND 12/1",
      matchId: "demo",
      seq: 8,
      url: "/",
    });

    expect(sent).toBe(1);
    expect(store.size()).toBe(1);
    expect(sender).toHaveBeenCalledTimes(2);
  });
});
