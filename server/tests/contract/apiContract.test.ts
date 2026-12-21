import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestHarness } from "../helpers/inMemoryFakes.js";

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
      .send({ email: "fan@example.com", password: "Password123!", name: "Fan One" });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.role).toBe("FAN");
    expect(signupRes.body.user.passwordHash).toBeUndefined();
    expect(typeof signupRes.body.token).toBe("string");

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
  });
});
