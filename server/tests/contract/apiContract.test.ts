import request from "supertest";
import { describe, expect, it } from "vitest";
import { SeedService } from "../../src/services/SeedService.js";
import { MatchContextBuilder } from "../../src/services/MatchContextBuilder.js";
import { ScorecardCalculator } from "../../src/services/ScorecardCalculator.js";
import { BcryptPasswordHasher } from "../../src/infrastructure/BcryptPasswordHasher.js";
import { createTestHarness, SilentLogger } from "../helpers/inMemoryFakes.js";

describe("Krikbuzz Live API contract", () => {
  it("returns 200 ok on GET /api/health", async () => {
    const { app } = await createTestHarness();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
    expect(res.headers["x-instance-id"]).toBe("test-api");
  });

  it("handles signup, login, JWT protection, and strict admin role enforcement", async () => {
    const { app, adminEmail, adminPassword } = await createTestHarness();

    const signupRes = await request(app)
      .post("/api/auth/signup")
      .send({
        email: "fan@example.com",
        password: "Password123!",
        name: "Fan One",
        role: "ADMIN",
      });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.role).toBe("FAN");
    expect(signupRes.body.user.passwordHash).toBeUndefined();
    expect(typeof signupRes.body.token).toBe("string");

    const lowerEscRes = await request(app)
      .post("/api/auth/signup")
      .send({
        email: "fan2@example.com",
        password: "Password123!",
        name: "Fan Two",
        role: "admin",
      });
    expect(lowerEscRes.status).toBe(201);
    expect(lowerEscRes.body.user.role).toBe("FAN");

    const dupRes = await request(app)
      .post("/api/auth/signup")
      .send({ email: "fan@example.com", password: "Password123!", name: "Fan One" });
    expect(dupRes.status).toBe(409);

    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "fan@example.com", password: "wrong" });
    expect(badLogin.status).toBe(401);

    const fanLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "fan@example.com", password: "Password123!" });
    expect(fanLogin.status).toBe(200);
    const fanToken = fanLogin.body.token as string;

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: adminEmail, password: adminPassword });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe("ADMIN");
    const adminToken = adminLogin.body.token as string;

    const noTokenSim = await request(app).post("/api/matches/demo/simulate");
    expect(noTokenSim.status).toBe(401);

    const invalidTokenSim = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(invalidTokenSim.status).toBe(401);

    const fanSim = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${fanToken}`);
    expect(fanSim.status).toBe(403);

    const adminSim = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminSim.status).toBe(200);
    expect(adminSim.body.ball.seq).toBe(1);
  });

  it("returns strictly ascending seq values and accurate legal-ball overs", async () => {
    const { app, matches } = await createTestHarness();

    matches.seedBall({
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
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: "Four!",
      createdAt: new Date(),
    });
    matches.seedBall({
      id: "b2",
      matchId: "demo",
      seq: 2,
      innings: 1,
      over: 0,
      ballInOver: 1,
      isLegal: false,
      runs: 0,
      extras: 1,
      extraType: "WD",
      isWicket: false,
      wicketType: null,
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: "Wide",
      createdAt: new Date(),
    });
    matches.seedBall({
      id: "b3",
      matchId: "demo",
      seq: 3,
      innings: 1,
      over: 0,
      ballInOver: 2,
      isLegal: true,
      runs: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: "Six!",
      createdAt: new Date(),
    });

    const matchesRes = await request(app).get("/api/matches");
    expect(matchesRes.status).toBe(200);
    const demo = matchesRes.body.matches.find((m: { id: string }) => m.id === "demo");
    expect(demo.scorecard.runs).toBe(11);
    expect(demo.scorecard.overs).toBe("0.2");
    expect(demo.scorecard.legalBalls).toBe(2);

    const ballsRes = await request(app).get("/api/matches/demo/balls?since=0");
    expect(ballsRes.status).toBe(200);
    const seqs = ballsRes.body.balls.map((b: { seq: number }) => b.seq);
    expect(seqs).toEqual([1, 2, 3]);
  });

  it("enforces prediction over-lock and duplicate protection", async () => {
    const { app, matches } = await createTestHarness();
    const signupRes = await request(app)
      .post("/api/auth/signup")
      .send({ email: "pred@example.com", password: "Password123!", name: "Predictor" });
    const token = signupRes.body.token as string;

    matches.seedBall({
      id: "b1",
      matchId: "demo",
      seq: 1,
      innings: 1,
      over: 0,
      ballInOver: 1,
      isLegal: true,
      runs: 1,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: "Single",
      createdAt: new Date(),
    });

    const lockedRes = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({ innings: 1, over: 0, bucket: "6-10" });
    expect(lockedRes.status).toBe(409);

    const validRes = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: "6-10" });
    expect(validRes.status).toBe(201);
    expect(validRes.body.prediction.bucket).toBe("6-10");

    const dupRes = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: "11+" });
    expect(dupRes.status).toBe(409);

    const invalidBucketRes = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({ innings: 1, over: 2, bucket: "20+" });
    expect(invalidBucketRes.status).toBe(400);
  });

  it("enforces chat sliding-window rate limit (429 on 6th) and AI moderation (422)", async () => {
    const { app, chat } = await createTestHarness();
    const signupRes = await request(app)
      .post("/api/auth/signup")
      .send({ email: "chatter@example.com", password: "Password123!", name: "Chatter" });
    const token = signupRes.body.token as string;

    for (let i = 0; i < 5; i += 1) {
      const okRes = await request(app)
        .post("/api/matches/demo/chat")
        .set("Authorization", `Bearer ${token}`)
        .send({ text: `Nice boundary shot ${i}` });
      expect(okRes.status).toBe(201);
    }

    const rateLimitedRes = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ text: "Sixth message in same 10s window" });
    expect(rateLimitedRes.status).toBe(429);

    const modUser = await request(app)
      .post("/api/auth/signup")
      .send({ email: "mod@example.com", password: "Password123!", name: "Abuser" });
    const modRes = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${modUser.body.token as string}`)
      .send({ text: "You are a total idiot and fuck this" });
    expect(modRes.status).toBe(422);
    expect(modRes.body.error).toBe("Message blocked by moderation");
    expect(chat.messages.length).toBe(5);
  });

  it("answers grounded match questions and refuses out-of-scope questions", async () => {
    const { app, matches } = await createTestHarness();
    matches.seedBall({
      id: "b1",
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
      batter: "R. Sharma",
      bowler: "M. Starc",
      commentary: "Six!",
      createdAt: new Date(),
    });

    const groundedRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "What is the current score and run rate?" });
    expect(groundedRes.status).toBe(200);
    expect(groundedRes.body.answer).toContain("6/0");
    expect(groundedRes.body.answer).toContain("0.1");

    const topScorerRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Who is the top scorer?" });
    expect(topScorerRes.status).toBe(200);
    expect(topScorerRes.body.answer).toContain("R. Sharma");
    expect(topScorerRes.body.answer).toContain("6 runs");

    const lastOverRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Runs in the last over?" });
    expect(lastOverRes.status).toBe(200);
    expect(lastOverRes.body.answer).toContain("6 runs");
    expect(lastOverRes.body.answer).toContain("over 1");

    const wicketsRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Total wickets so far?" });
    expect(wicketsRes.status).toBe(200);
    expect(wicketsRes.body.answer).toContain("0 wickets");

    const refusalRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "What is the weather at the stadium tomorrow?" });
    expect(refusalRes.status).toBe(200);
    expect(refusalRes.body.answer).toBe(
      "I can only answer questions using this match's data, and that information is not available.",
    );
    expect(refusalRes.body.answer).not.toMatch(/\d/);

    const salaryRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "How much did Virat Kohli get paid in IPL 2025?" });
    expect(salaryRes.status).toBe(200);
    expect(salaryRes.body.answer).toBe(
      "I can only answer questions using this match's data, and that information is not available.",
    );
    expect(salaryRes.body.answer).not.toMatch(/\d/);

    const tomorrowRes = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Who won tomorrow's match?" });
    expect(tomorrowRes.status).toBe(200);
    expect(tomorrowRes.body.answer).toBe(
      "I can only answer questions using this match's data, and that information is not available.",
    );
    expect(tomorrowRes.body.answer).not.toMatch(/\d/);
  });

  it("isolates chat, predictions, leaderboard, summaries, and ask AI per match", async () => {
    const harness = await createTestHarness();
    const { app, users, matches, summaries, adminEmail, adminPassword } = harness;
    const calculator = new ScorecardCalculator();
    const seeder = new SeedService(
      {
        port: 4000,
        nodeEnv: "test",
        instanceId: "test-api",
        databaseUrl: "postgresql://test",
        redisUrl: "redis://test",
        frontendUrls: ["http://localhost:3000"],
        jwtSecret: "test-jwt-secret-key-at-least-32-chars",
        jwtExpiresIn: "1h",
        adminEmail,
        adminPassword,
        adminName: "Test Admin",
        runSimulator: false,
        runSeed: true,
        simulatorIntervalMs: 2500,
        ballCacheLimit: 250,
        maxWsConnections: 5000,
        wsPath: "/ws",
        wsHeartbeatIntervalMs: 30000,
        wsMaxPayloadBytes: 65536,
        llmApiKey: null,
        llmProvider: "auto",
        llmModel: null,
        llmFallbackApiKey: null,
        llmFallbackProvider: "auto",
        llmFallbackModel: null,
        chatRateLimitMax: 5,
        chatRateLimitWindowMs: 10000,
        authRateLimitMax: 30,
        authRateLimitWindowMs: 60000,
      },
      users,
      matches,
      new BcryptPasswordHasher(4),
      new SilentLogger(),
      summaries,
      new MatchContextBuilder(calculator),
    );
    await seeder.seed();

    const listRes = await request(app).get("/api/matches");
    expect(listRes.status).toBe(200);
    const ids = listRes.body.matches.map((m: { id: string }) => m.id);
    expect(ids).toEqual(["demo", "eng-vs-sa", "nz-vs-pak"]);

    const nzPak = listRes.body.matches.find((m: { id: string }) => m.id === "nz-vs-pak");
    expect(nzPak.status).toBe("COMPLETED");
    expect(nzPak.recentBalls.length).toBe(6);
    expect(nzPak.statusText).toMatch(/New Zealand won by \d+ run/);

    const demoFanLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "demo.fan@krikbuzz.live", password: "DemoFan@1234" });
    expect(demoFanLogin.status).toBe(200);
    const token = demoFanLogin.body.token as string;

    const indChat = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ text: "IND match test" });
    expect(indChat.status).toBe(201);

    const engChat = await request(app).get("/api/matches/eng-vs-sa/chat");
    expect(engChat.status).toBe(200);
    expect(engChat.body.messages).toEqual([]);

    const nzChat = await request(app).get("/api/matches/nz-vs-pak/chat");
    expect(nzChat.status).toBe(200);
    expect(nzChat.body.messages).toEqual([]);

    const demoChat = await request(app).get("/api/matches/demo/chat");
    expect(demoChat.body.messages.map((m: { text: string }) => m.text)).toEqual([
      "IND match test",
    ]);

    const demoPred = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: "6-10" });
    expect(demoPred.status).toBe(201);

    const engMyPreds = await request(app)
      .get("/api/matches/eng-vs-sa/predictions/me")
      .set("Authorization", `Bearer ${token}`);
    expect(engMyPreds.status).toBe(200);
    expect(engMyPreds.body.predictions).toEqual([]);

    const nzAsk = await request(app)
      .post("/api/matches/nz-vs-pak/ask")
      .send({ question: "Who is the top scorer?" });
    expect(nzAsk.status).toBe(200);
    expect(nzAsk.body.answer).not.toMatch(/Kohli|Sharma/i);

    const nzSummaries = await request(app).get("/api/matches/nz-vs-pak/summaries");
    expect(nzSummaries.status).toBe(200);
    expect(nzSummaries.body.summaries.length).toBe(2);

    await matches.upsertSeedMatch({
      id: "eng-vs-sa",
      title: "T20 Night Clash · Match 2",
      teamA: "ENG",
      teamB: "SA",
      status: "LIVE",
      currentInnings: 2,
      totalOvers: 5,
    });
    matches.seedBall({
      id: "eng-b1",
      matchId: "eng-vs-sa",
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
      batter: "P. Salt",
      bowler: "K. Rabada",
      commentary: "Four",
      createdAt: new Date(),
    });
    const guardRes = await request(app).get("/api/matches");
    const engSa = guardRes.body.matches.find((m: { id: string }) => m.id === "eng-vs-sa");
    expect(engSa.scorecard.currentInnings).toBe(1);
    expect(engSa.scorecard.target).toBeNull();
    expect(engSa.scorecard.requiredRuns).toBeNull();
    expect(engSa.statusText).toBe("First innings in progress");
    expect(engSa.statusText).not.toMatch(/need \d+ off \d+/i);
  });

  it("defaults invalid or empty since queries to 0 and supports explicit delivery overrides plus monotonic rollover seq", async () => {
    const { app, matches, adminEmail, adminPassword } = await createTestHarness();
    await matches.upsertSeedMatch({
      id: "rollover-test",
      title: "Rollover Check",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 1,
    });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: adminEmail, password: adminPassword });
    const adminToken = adminLogin.body.token as string;

    const sixRes = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ runs: 6, batter: "V. Kohli", bowler: "M. Starc" });
    expect(sixRes.status).toBe(200);
    expect(sixRes.body.ball.seq).toBe(1);
    expect(sixRes.body.ball.runs).toBe(6);
    expect(sixRes.body.ball.batter).toBe("V. Kohli");
    expect(sixRes.body.ball.isLegal).toBe(true);

    const wideRes = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isWide: true });
    expect(wideRes.status).toBe(200);
    expect(wideRes.body.ball.seq).toBe(2);
    expect(wideRes.body.ball.isLegal).toBe(false);
    expect(wideRes.body.ball.extraType).toBe("WD");
    expect(wideRes.body.ball.extras).toBe(1);

    const wicketRes = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isWicket: true, wicketType: "CAUGHT" });
    expect(wicketRes.status).toBe(200);
    expect(wicketRes.body.ball.isWicket).toBe(true);
    expect(wicketRes.body.ball.wicketType).toBe("CAUGHT");

    for (const query of ["", "abc", "-5", "NaN"]) {
      const ballsRes = await request(app).get(
        `/api/matches/demo/balls?since=${encodeURIComponent(query)}`,
      );
      expect(ballsRes.status).toBe(200);
      expect(ballsRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([
        1, 2, 3,
      ]);
    }

    for (let i = 0; i < 6; i += 1) {
      const bRes = await request(app)
        .post("/api/matches/demo/simulate")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ runs: 1 });
      expect(bRes.status).toBe(200);
    }

    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "COMPLETED",
      currentInnings: 2,
      totalOvers: 5,
    });
    const lastBeforeRollover =
      (await matches.getBallsByMatch("demo")).at(-1)?.seq ?? 0;

    const afterRollover = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(afterRollover.status).toBe(200);
    expect(afterRollover.body.wasReset).toBe(true);
    expect(afterRollover.body.ball.seq).toBe(lastBeforeRollover + 1);
    expect(afterRollover.body.ball.seq).toBeGreaterThan(1);
    expect(afterRollover.body.scorecard.currentInnings).toBe(1);

    const postRolloverSince = await request(app).get(
      `/api/matches/demo/balls?since=${lastBeforeRollover}`,
    );
    expect(postRolloverSince.status).toBe(200);
    expect(
      postRolloverSince.body.balls.map((b: { seq: number }) => b.seq),
    ).toEqual([lastBeforeRollover + 1]);
  });
});
