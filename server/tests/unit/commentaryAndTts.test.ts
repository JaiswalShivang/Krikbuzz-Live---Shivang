import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createTtsRouter } from "../../src/http/routes/ttsRouter.js";
import type { ILlmProvider } from "../../src/core/interfaces/ILlmProvider.js";
import { FallbackLlmProvider } from "../../src/infrastructure/llm/FallbackLlmProvider.js";
import { GeminiLlmProvider } from "../../src/infrastructure/llm/GeminiLlmProvider.js";
import { computeRateLimitCooldownMs } from "../../src/infrastructure/llm/rateLimitCooldown.js";
import type { ITtsSynthesizer } from "../../src/infrastructure/tts/EdgeTtsSynthesizer.js";
import { LruTtsCache } from "../../src/infrastructure/tts/LruTtsCache.js";
import { AiMatchService } from "../../src/services/AiMatchService.js";
import { MatchContextBuilder } from "../../src/services/MatchContextBuilder.js";
import { ScorecardCalculator } from "../../src/services/ScorecardCalculator.js";
import { sanitizeCommentary } from "../../src/services/commentary/commentarySanitizer.js";
import {
  FALLBACK_COMMENTARY_TEMPLATES,
  FallbackCommentarySelector,
  interpolateTemplate,
  type CommentaryOutcomeKey,
} from "../../src/services/commentary/fallbackCommentaryPool.js";
import {
  InMemoryInningsSummaryRepository,
  InMemoryMatchRepository,
  InMemoryPubSubBus,
  SilentLogger,
} from "../helpers/inMemoryFakes.js";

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

describe("AiMatchService LLM quota protection", () => {
  it("skips LLM calls when zero fans are subscribed and resumes when a fan connects", async () => {
    const matches = new InMemoryMatchRepository();
    const summaries = new InMemoryInningsSummaryRepository();
    const pubSub = new InMemoryPubSubBus();
    const calculator = new ScorecardCalculator();
    const contextBuilder = new MatchContextBuilder(calculator);
    const generate = vi.fn(async () => "Cracked through covers for four");
    const llm: ILlmProvider = { name: "mock", generate };

    const service = new AiMatchService(
      matches,
      summaries,
      contextBuilder,
      llm,
      pubSub,
      "api-test",
      new SilentLogger(),
    );

    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });

    const ball1 = {
      id: "b1",
      matchId: "demo",
      seq: 1,
      innings: 1,
      over: 0,
      ballInOver: 1,
      isLegal: true,
      runs: 4,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      batter: "V. Kohli",
      bowler: "M. Starc",
      commentary: null,
      createdAt: new Date(),
    };
    matches.seedBall(ball1);

    await service.enrichBallCommentary(ball1);
    expect(generate).toHaveBeenCalledTimes(0);

    await pubSub.subscribe("match:demo", () => {});
    const ball2 = { ...ball1, id: "b2", seq: 2, ballInOver: 2 };
    matches.seedBall(ball2);

    await service.enrichBallCommentary(ball2);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("skips LLM calls on routine balls even with subscribers and invokes LLM on 4, 6, W", async () => {
    const matches = new InMemoryMatchRepository();
    const summaries = new InMemoryInningsSummaryRepository();
    const pubSub = new InMemoryPubSubBus();
    const calculator = new ScorecardCalculator();
    const contextBuilder = new MatchContextBuilder(calculator);
    const generate = vi.fn(async () => "Smashed cleanly over mid-wicket");
    const llm: ILlmProvider = { name: "mock", generate };

    const service = new AiMatchService(
      matches,
      summaries,
      contextBuilder,
      llm,
      pubSub,
      "api-test",
      new SilentLogger(),
    );

    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });
    await pubSub.subscribe("match:demo", () => {});

    const routineRuns = [0, 1, 2, 3];
    for (let i = 0; i < routineRuns.length; i += 1) {
      const b = {
        id: `r-${i + 1}`,
        matchId: "demo",
        seq: i + 1,
        innings: 1,
        over: 0,
        ballInOver: i + 1,
        isLegal: true,
        runs: routineRuns[i]!,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        batter: "V. Kohli",
        bowler: "M. Starc",
        commentary: null,
        createdAt: new Date(),
      };
      matches.seedBall(b);
      await service.enrichBallCommentary(b);
    }
    expect(generate).toHaveBeenCalledTimes(0);

    const sixBall = {
      id: "hi-5",
      matchId: "demo",
      seq: 5,
      innings: 1,
      over: 0,
      ballInOver: 5,
      isLegal: true,
      runs: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      batter: "V. Kohli",
      bowler: "M. Starc",
      commentary: null,
      createdAt: new Date(),
    };
    matches.seedBall(sixBall);
    await service.enrichBallCommentary(sixBall);
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

describe("AiMatchService expanded fallback answers", () => {
  const refusal =
    "I can only answer questions using this match's data, and that information is not available.";

  async function seedRichMatch() {
    const matches = new InMemoryMatchRepository();
    const summaries = new InMemoryInningsSummaryRepository();
    const pubSub = new InMemoryPubSubBus();
    const calculator = new ScorecardCalculator();
    const contextBuilder = new MatchContextBuilder(calculator);
    const llm: ILlmProvider = { name: "noop", generate: async () => null };

    const service = new AiMatchService(
      matches,
      summaries,
      contextBuilder,
      llm,
      pubSub,
      "api-test",
      new SilentLogger(),
    );

    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });

    const sampleBalls = [
      { id: "b1", seq: 1, over: 0, ballInOver: 1, runs: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null, batter: "V. Kohli", bowler: "M. Starc" },
      { id: "b2", seq: 2, over: 0, ballInOver: 2, runs: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null, batter: "V. Kohli", bowler: "M. Starc" },
      { id: "b3", seq: 3, over: 0, ballInOver: 2, runs: 0, extras: 1, extraType: "WD", isLegal: false, isWicket: false, wicketType: null, batter: "V. Kohli", bowler: "M. Starc" },
      { id: "b4", seq: 4, over: 1, ballInOver: 1, runs: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null, batter: "R. Sharma", bowler: "P. Cummins" },
      { id: "b5", seq: 5, over: 1, ballInOver: 2, runs: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null, batter: "R. Sharma", bowler: "P. Cummins" },
    ];

    for (const ball of sampleBalls) {
      matches.seedBall({
        ...ball,
        matchId: "demo",
        innings: 1,
        commentary: null,
        createdAt: new Date(),
      });
    }

    return service;
  }

  it("answers total sixes, player strike rate, specific over runs, and refuses unknown players", async () => {
    const service = await seedRichMatch();

    const sixes = await service.askMatch("demo", "How many sixes were hit?");
    expect(sixes).toContain("2 sixes");

    const kohli = await service.askMatch("demo", "What is Kohli's strike rate?");
    expect(kohli).toContain("V. Kohli");
    expect(kohli).toContain("10 runs");
    expect(kohli).toContain("SR 500");

    const overTwo = await service.askMatch("demo", "Runs in over 2?");
    expect(overTwo).toContain("7 runs");
    expect(overTwo).toContain("over 2");

    const highestOver = await service.askMatch("demo", "Which was the highest over?");
    expect(highestOver).toContain("over 1");
    expect(highestOver).toContain("11 runs");

    const wides = await service.askMatch("demo", "How many wides bowled?");
    expect(wides).toContain("1 wide");

    const unknownPlayer = await service.askMatch("demo", "How many runs did Tendulkar score?");
    expect(unknownPlayer).toBe(refusal);
  });

  it("skips upstream LLM for idle background commentary and innings summary when 0 WS clients are subscribed, but allows forceAi or active viewers", async () => {
    const matches = new InMemoryMatchRepository();
    const summaries = new InMemoryInningsSummaryRepository();
    const pubSub = new InMemoryPubSubBus();
    const calculator = new ScorecardCalculator();
    const contextBuilder = new MatchContextBuilder(calculator);
    const generate = vi.fn<ILlmProvider["generate"]>(async () =>
      "- Highlight 1\n- Highlight 2\n- Highlight 3",
    );
    const llm: ILlmProvider = { name: "mock", generate };

    const service = new AiMatchService(
      matches,
      summaries,
      contextBuilder,
      llm,
      pubSub,
      "api-test",
      new SilentLogger(),
    );

    const match = {
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE" as const,
      currentInnings: 1,
      totalOvers: 5,
    };
    matches.seedMatch(match);

    const sixBall = {
      id: "b-idle-6",
      matchId: "demo",
      seq: 1,
      innings: 1,
      over: 0,
      ballInOver: 1,
      isLegal: true,
      runs: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      batter: "V. Kohli",
      bowler: "M. Starc",
      commentary: null,
      createdAt: new Date(),
    };
    matches.seedBall(sixBall);

    await service.enrichBallCommentary(sixBall);
    await service.generateInningsSummary(match, 1, [sixBall]);
    expect(generate).toHaveBeenCalledTimes(0);

    await service.enrichBallCommentary(sixBall, { forceAi: true });
    await service.generateInningsSummary(match, 1, [sixBall], { forceAi: true });
    expect(generate).toHaveBeenCalledTimes(2);

    await pubSub.subscribe("match:demo", () => {});
    await service.generateInningsSummary(match, 1, [sixBall]);
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("chains multi-model fallback providers and applies 10m cooldown for daily quota 429 vs 30s for bursts", async () => {
    expect(
      computeRateLimitCooldownMs("You exceeded your current quota", null),
    ).toBe(600000);
    expect(computeRateLimitCooldownMs("Rate limit", "120")).toBe(600000);
    expect(computeRateLimitCooldownMs("Too many requests per minute", "15")).toBe(
      30000,
    );

    const calls: string[] = [];
    const primary: ILlmProvider = {
      name: "gemini",
      generate: async () => {
        calls.push("p1");
        return null;
      },
    };
    const secondary: ILlmProvider = {
      name: "gemini",
      generate: async () => {
        calls.push("p2");
        return null;
      },
    };
    const groqFallback: ILlmProvider = {
      name: "groq",
      generate: async () => {
        calls.push("groq");
        return "Grounded fallback response";
      },
    };

    const chain = new FallbackLlmProvider([primary, secondary, groqFallback]);
    expect(chain.name).toBe("gemini+groq");
    const out = await chain.generate({
      systemPrompt: "sys",
      userPrompt: "usr",
      temperature: 0,
    });
    expect(out).toBe("Grounded fallback response");
    expect(calls).toEqual(["p1", "p2", "groq"]);

    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes("gemini-2.5-flash-lite")) {
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Secondary OK" }] } }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          error: { code: 429, message: "You exceeded your current quota" },
        }),
        { status: 429 },
      );
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as typeof fetch;

    try {
      const logger = new SilentLogger();
      const g1 = new GeminiLlmProvider("test-key", "gemini-2.5-flash", logger);
      const g2 = new GeminiLlmProvider("test-key", "gemini-2.5-flash-lite", logger);
      const multi = new FallbackLlmProvider([g1, g2]);

      expect(
        await multi.generate({ systemPrompt: "s", userPrompt: "u", temperature: 0 }),
      ).toBe("Secondary OK");
      expect(fetchMock).toHaveBeenCalledTimes(2);

      expect(
        await multi.generate({ systemPrompt: "s", userPrompt: "u", temperature: 0 }),
      ).toBe("Secondary OK");
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("handles standalone Wickets? fallback and sends 1-based overNumber to LLM", async () => {
    const matches = new InMemoryMatchRepository();
    const summaries = new InMemoryInningsSummaryRepository();
    const pubSub = new InMemoryPubSubBus();
    const calculator = new ScorecardCalculator();
    const contextBuilder = new MatchContextBuilder(calculator);

    let capturedPrompt = "";
    const captureLlm: ILlmProvider = {
      name: "capture",
      generate: async (req) => {
        capturedPrompt = req.userPrompt;
        return null;
      },
    };

    const service = new AiMatchService(
      matches,
      summaries,
      contextBuilder,
      captureLlm,
      pubSub,
      "api-test",
      new SilentLogger(),
    );

    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });
    matches.seedBall({
      id: "w-1",
      matchId: "demo",
      seq: 1,
      innings: 1,
      over: 0,
      ballInOver: 1,
      isLegal: true,
      runs: 0,
      extras: 0,
      extraType: null,
      isWicket: true,
      wicketType: "BOWLED",
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: null,
      createdAt: new Date(),
    });

    const answer = await service.askMatch("demo", "Wickets?");
    expect(answer).toContain("1 wicket");
    expect(answer).toContain("IND: 1");
    expect(capturedPrompt).toContain('"overNumber":1');
    expect(capturedPrompt).not.toContain('"over":0');
  });
});
