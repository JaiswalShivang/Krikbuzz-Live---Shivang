import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createTtsRouter } from "../../src/http/routes/ttsRouter.js";
import type { ITtsSynthesizer } from "../../src/infrastructure/tts/EdgeTtsSynthesizer.js";
import { LruTtsCache } from "../../src/infrastructure/tts/LruTtsCache.js";
import { sanitizeCommentary } from "../../src/services/commentary/commentarySanitizer.js";
import {
  FALLBACK_COMMENTARY_TEMPLATES,
  FallbackCommentarySelector,
  interpolateTemplate,
  type CommentaryOutcomeKey,
} from "../../src/services/commentary/fallbackCommentaryPool.js";
import { SilentLogger } from "../helpers/inMemoryFakes.js";

describe("sanitizeCommentary", () => {
  it("trims and collapses repeated whitespace", () => {
    expect(sanitizeCommentary("   Cracked   through   covers  for   four  ")).toBe(
      "Cracked through covers for four",
    );
  });

  it("removes leading over prefix", () => {
    expect(sanitizeCommentary("4.1: Tracer bullet straight to the rope")).toBe(
      "Tracer bullet straight to the rope",
    );
    expect(sanitizeCommentary("0.3 - Right on the money")).toBe(
      "Right on the money",
    );
    expect(sanitizeCommentary("2.5 – Huge six into the stands")).toBe(
      "Huge six into the stands",
    );
  });

  it("strips wrapping straight and curly quotes", () => {
    expect(sanitizeCommentary('"Shattered the stumps with sheer pace"')).toBe(
      "Shattered the stumps with sheer pace",
    );
    expect(sanitizeCommentary("“Into the stands over long on”")).toBe(
      "Into the stands over long on",
    );
    expect(sanitizeCommentary("‘Clean strike down the ground’")).toBe(
      "Clean strike down the ground",
    );
  });

  it("strips markdown characters", () => {
    expect(sanitizeCommentary("**Massive** _six_ #live `boom`")).toBe(
      "Massive six live boom",
    );
  });

  it("truncates to at most 12 words without dangling separators", () => {
    const input =
      "One two three four five six seven eight nine ten eleven - thirteen fourteen";
    const result = sanitizeCommentary(input);
    expect(result).toBe(
      "One two three four five six seven eight nine ten eleven",
    );
    expect(result!.split(" ").length).toBeLessThanOrEqual(12);
  });

  it("returns null when fewer than 2 words remain", () => {
    expect(sanitizeCommentary("")).toBeNull();
    expect(sanitizeCommentary("4.1:")).toBeNull();
    expect(sanitizeCommentary("FOUR")).toBeNull();
    expect(sanitizeCommentary("***")).toBeNull();
  });
});

describe("FallbackCommentarySelector", () => {
  const outcomes: readonly CommentaryOutcomeKey[] = [
    "0",
    "1",
    "2",
    "3",
    "4",
    "6",
    "W",
    "WD",
    "NB",
  ];

  it("has at least 8 distinct templates per outcome and all are 6 to 9 words after interpolation", () => {
    for (const outcome of outcomes) {
      const templates = FALLBACK_COMMENTARY_TEMPLATES[outcome];
      expect(templates.length).toBeGreaterThanOrEqual(8);
      expect(new Set(templates).size).toBe(templates.length);

      for (const template of templates) {
        const singleName = interpolateTemplate(template, "Kohli", "Starc");
        const singleWords = singleName.split(/\s+/).filter(Boolean).length;
        expect(
          singleWords,
          `${outcome} (1-word names): "${singleName}" has ${singleWords} words`,
        ).toBeGreaterThanOrEqual(6);
        expect(
          singleWords,
          `${outcome} (1-word names): "${singleName}" has ${singleWords} words`,
        ).toBeLessThanOrEqual(9);

        const fullName = interpolateTemplate(template, "R. Sharma", "J. Bumrah");
        const fullWords = fullName.split(/\s+/).filter(Boolean).length;
        expect(
          fullWords,
          `${outcome} (2-word names): "${fullName}" has ${fullWords} words`,
        ).toBeGreaterThanOrEqual(6);
        expect(
          fullWords,
          `${outcome} (2-word names): "${fullName}" has ${fullWords} words`,
        ).toBeLessThanOrEqual(9);
      }
    }
  });

  it("never repeats the same template on consecutive identical outcomes", () => {
    const selector = new FallbackCommentarySelector(() => 0);
    const ball = {
      batter: "Kohli",
      bowler: "Starc",
      runs: 1,
      isWicket: false,
      extraType: null,
    };

    const first = selector.pick("demo", ball);
    const second = selector.pick("demo", ball);
    expect(second).not.toBe(first);
  });
});

describe("LruTtsCache", () => {
  it("evicts least-recently-used entry when exceeding capacity", () => {
    const cache = new LruTtsCache(2, 60_000);
    cache.set("a", Buffer.from("1"));
    cache.set("b", Buffer.from("2"));
    expect(cache.get("a")?.toString()).toBe("1");
    cache.set("c", Buffer.from("3"));

    expect(cache.get("b")).toBeNull();
    expect(cache.get("a")?.toString()).toBe("1");
    expect(cache.get("c")?.toString()).toBe("3");
  });

  it("expires entries after TTL using fake timers", () => {
    vi.useFakeTimers();
    try {
      const cache = new LruTtsCache(40, 5 * 60 * 1000, () => Date.now());
      cache.set("high:Four", Buffer.from("audio"));
      expect(cache.get("high:Four")?.toString()).toBe("audio");

      vi.advanceTimersByTime(5 * 60 * 1000 - 1);
      expect(cache.get("high:Four")?.toString()).toBe("audio");

      vi.advanceTimersByTime(2);
      expect(cache.get("high:Four")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("POST /api/tts", () => {
  function buildApp(synthesizer: ITtsSynthesizer) {
    const app = express();
    app.use(
      "/api/tts",
      createTtsRouter({
        synthesizer,
        logger: new SilentLogger(),
      }),
    );
    return app;
  }

  it("rejects empty, overly long, unsafe-only, and invalid excitement payloads with 400", async () => {
    const synthesize = vi.fn(async () => Buffer.from("mp3"));
    const app = buildApp({ synthesize });

    expect((await request(app).post("/api/tts").send({ text: "   " })).status).toBe(400);
    expect(
      (await request(app).post("/api/tts").send({ text: "a".repeat(141) })).status,
    ).toBe(400);
    expect(
      (await request(app).post("/api/tts").send({ text: "<>&\u0007" })).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/api/tts")
          .send({ text: "Great shot", excitement: "extreme" })
      ).status,
    ).toBe(400);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it("returns 204 when synthesis times out or fails upstream", async () => {
    const appNull = buildApp({
      synthesize: async () => null,
    });
    expect(
      (await request(appNull).post("/api/tts").send({ text: "Shattered the stumps" })).status,
    ).toBe(204);

    const appThrow = buildApp({
      synthesize: async () => {
        throw new Error("upstream down");
      },
    });
    expect(
      (await request(appThrow).post("/api/tts").send({ text: "Shattered the stumps" })).status,
    ).toBe(204);
  });

  it("returns 200 audio/mpeg with no-store header and caches successful hits", async () => {
    const fakeMp3 = Buffer.from([0xff, 0xfb, 0x90, 0x64]);
    const synthesize = vi.fn(async () => fakeMp3);
    const app = buildApp({ synthesize });

    const first = await request(app)
      .post("/api/tts")
      .send({ text: "Cracked through covers <fast>", excitement: "high" });
    expect(first.status).toBe(200);
    expect(first.headers["content-type"]).toContain("audio/mpeg");
    expect(first.headers["cache-control"]).toBe("no-store");
    expect(Buffer.from(first.body)).toEqual(fakeMp3);

    const second = await request(app)
      .post("/api/tts")
      .send({ text: "Cracked through covers <fast>", excitement: "high" });
    expect(second.status).toBe(200);
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(synthesize).toHaveBeenCalledWith("Cracked through covers fast", "high");
  });
});
