import { describe, expect, it } from "vitest";
import type { BallRecord, MatchRecord } from "../../src/core/types/domain.js";
import { BallGenerator } from "../../src/services/BallGenerator.js";
import { ScorecardCalculator } from "../../src/services/ScorecardCalculator.js";
import { createTestHarness } from "../helpers/inMemoryFakes.js";

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    id: `b-${overrides.seq}`,
    matchId: "demo",
    innings: 1,
    over: 0,
    ballInOver: 1,
    isLegal: true,
    runs: 0,
    extras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    batter: "R. Sharma",
    bowler: "M. Starc",
    commentary: null,
    createdAt: new Date(),
    ...overrides,
  };
}

describe("ScorecardCalculator", () => {
  const calculator = new ScorecardCalculator();
  const match: MatchRecord = {
    id: "demo",
    title: "IND vs AUS - Live T5",
    teamA: "IND",
    teamB: "AUS",
    status: "LIVE",
    currentInnings: 1,
    totalOvers: 5,
  };

  it("counts overs strictly from legal balls and includes extras in runs and run rate", () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 0, ballInOver: 1, runs: 4 }),
      makeBall({ seq: 2, over: 0, ballInOver: 1, isLegal: false, extras: 1, extraType: "WD" }),
      makeBall({ seq: 3, over: 0, ballInOver: 2, runs: 1 }),
      makeBall({ seq: 4, over: 0, ballInOver: 2, isLegal: false, runs: 1, extras: 1, extraType: "NB" }),
      makeBall({ seq: 5, over: 0, ballInOver: 3, isWicket: true, wicketType: "BOWLED" }),
    ];

    const scorecard = calculator.calculate(match, balls);
    expect(scorecard.runs).toBe(8);
    expect(scorecard.wickets).toBe(1);
    expect(scorecard.legalBalls).toBe(3);
    expect(scorecard.overs).toBe("0.3");
    expect(scorecard.runRate).toBe(16);
  });

  it("rolls overs from 0.5 to 1.0 on the sixth legal delivery", () => {
    const balls = Array.from({ length: 6 }, (_, idx) =>
      makeBall({ seq: idx + 1, over: 0, ballInOver: idx + 1, runs: 1 }),
    );
    const scorecard = calculator.calculate(match, balls);
    expect(scorecard.overs).toBe("1.0");
    expect(scorecard.runs).toBe(6);
    expect(scorecard.runRate).toBe(6);
  });
});

describe("Prediction scoring engine", () => {
  it("awards 10 for exact bucket, 3 for adjacent bucket, and 0 for miss", async () => {
    const harness = await createTestHarness();
    const fanExact = await harness.users.create({
      email: "exact@test.com",
      passwordHash: "hash",
      name: "Exact Fan",
      role: "FAN",
    });
    const fanAdjacent = await harness.users.create({
      email: "adj@test.com",
      passwordHash: "hash",
      name: "Adjacent Fan",
      role: "FAN",
    });
    const fanMiss = await harness.users.create({
      email: "miss@test.com",
      passwordHash: "hash",
      name: "Miss Fan",
      role: "FAN",
    });

    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanExact.id,
      innings: 1,
      over: 0,
      bucket: "0-5",
    });
    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanAdjacent.id,
      innings: 1,
      over: 0,
      bucket: "6-10",
    });
    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanMiss.id,
      innings: 1,
      over: 0,
      bucket: "11+",
    });

    const overBalls: BallRecord[] = [
      makeBall({ seq: 1, over: 0, ballInOver: 1, runs: 1 }),
      makeBall({ seq: 2, over: 0, ballInOver: 2, runs: 0 }),
      makeBall({ seq: 3, over: 0, ballInOver: 3, runs: 2 }),
      makeBall({ seq: 4, over: 0, ballInOver: 4, runs: 1 }),
      makeBall({ seq: 5, over: 0, ballInOver: 5, runs: 0 }),
      makeBall({ seq: 6, over: 0, ballInOver: 6, runs: 1 }),
    ];

    const leaderboard = await harness.predictionService.scoreCompletedOver(
      "demo",
      1,
      0,
      overBalls,
    );

    expect(leaderboard).toEqual([
      {
        rank: 1,
        userId: fanExact.id,
        userName: "Exact Fan",
        points: 10,
        predictionsScored: 1,
        exactHits: 1,
      },
      {
        rank: 2,
        userId: fanAdjacent.id,
        userName: "Adjacent Fan",
        points: 3,
        predictionsScored: 1,
        exactHits: 0,
      },
      {
        rank: 3,
        userId: fanMiss.id,
        userName: "Miss Fan",
        points: 0,
        predictionsScored: 1,
        exactHits: 0,
      },
    ]);

    const published = harness.pubSub.published.find(
      (event) => event.channel === "match:demo",
    );
    expect(published).toBeDefined();
    const parsed = JSON.parse(published!.payload) as {
      type: string;
      payload: { overRuns: number; actualBucket: string };
    };
    expect(parsed.type).toBe("leaderboard");
    expect(parsed.payload.overRuns).toBe(5);
    expect(parsed.payload.actualBucket).toBe("0-5");
  });

  it("handles 6-10 and 11+ bucket boundaries symmetrically", async () => {
    const harness = await createTestHarness();
    const fanLow = await harness.users.create({
      email: "low@test.com",
      passwordHash: "hash",
      name: "Low Fan",
      role: "FAN",
    });
    const fanMid = await harness.users.create({
      email: "mid@test.com",
      passwordHash: "hash",
      name: "Mid Fan",
      role: "FAN",
    });
    const fanHigh = await harness.users.create({
      email: "high@test.com",
      passwordHash: "hash",
      name: "High Fan",
      role: "FAN",
    });

    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanLow.id,
      innings: 1,
      over: 1,
      bucket: "0-5",
    });
    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanMid.id,
      innings: 1,
      over: 1,
      bucket: "6-10",
    });
    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fanHigh.id,
      innings: 1,
      over: 1,
      bucket: "11+",
    });

    const overBalls: BallRecord[] = [
      makeBall({ seq: 7, over: 1, ballInOver: 1, runs: 6 }),
      makeBall({ seq: 8, over: 1, ballInOver: 2, runs: 4 }),
      makeBall({ seq: 9, over: 1, ballInOver: 3, runs: 1 }),
      makeBall({ seq: 10, over: 1, ballInOver: 4, runs: 0 }),
      makeBall({ seq: 11, over: 1, ballInOver: 5, runs: 0 }),
      makeBall({ seq: 12, over: 1, ballInOver: 6, runs: 0 }),
    ];

    const leaderboard = await harness.predictionService.scoreCompletedOver(
      "demo",
      1,
      1,
      overBalls,
    );

    const byUser = new Map(leaderboard.map((entry) => [entry.userId, entry.points]));
    expect(byUser.get(fanHigh.id)).toBe(10);
    expect(byUser.get(fanMid.id)).toBe(3);
    expect(byUser.get(fanLow.id)).toBe(0);
  });
});

describe("BallGenerator strike rotation", () => {
  const calculator = new ScorecardCalculator();
  const generator = new BallGenerator(calculator);
  const match: MatchRecord = {
    id: "demo",
    title: "IND vs AUS - Live T5",
    teamA: "IND",
    teamB: "AUS",
    status: "LIVE",
    currentInnings: 1,
    totalOvers: 5,
  };

  it("keeps striker on 0, 2, 4, 6 and non-run extras, rotates on 1/3 and end of over, replaces on wicket", () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 0, ballInOver: 1, runs: 4, batter: "R. Sharma" }),
    ];
    expect(generator.planNextBall(match, balls, 2).ball.batter).toBe("R. Sharma");

    balls.push(
      makeBall({ seq: 2, over: 0, ballInOver: 2, runs: 4, batter: "R. Sharma" }),
    );
    expect(generator.planNextBall(match, balls, 3).ball.batter).toBe("R. Sharma");

    balls.push(
      makeBall({ seq: 3, over: 0, ballInOver: 2, isLegal: false, extras: 1, extraType: "WD", runs: 0, batter: "R. Sharma" }),
    );
    expect(generator.planNextBall(match, balls, 4).ball.batter).toBe("R. Sharma");

    balls.push(
      makeBall({ seq: 4, over: 0, ballInOver: 3, runs: 1, batter: "R. Sharma" }),
    );
    expect(generator.planNextBall(match, balls, 5).ball.batter).toBe("Y. Jaiswal");

    balls.push(
      makeBall({ seq: 5, over: 0, ballInOver: 4, runs: 2, batter: "Y. Jaiswal" }),
    );
    expect(generator.planNextBall(match, balls, 6).ball.batter).toBe("Y. Jaiswal");

    balls.push(
      makeBall({ seq: 6, over: 0, ballInOver: 5, isWicket: true, wicketType: "BOWLED", batter: "Y. Jaiswal" }),
    );
    expect(generator.planNextBall(match, balls, 7).ball.batter).toBe("V. Kohli");

    balls.push(
      makeBall({ seq: 7, over: 0, ballInOver: 6, runs: 1, batter: "V. Kohli" }),
    );
    expect(generator.planNextBall(match, balls, 8).ball.batter).toBe("V. Kohli");
  });

  it("swaps strike at end of over when 6th legal ball is a dot", () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 0, ballInOver: 1, runs: 0, batter: "R. Sharma" }),
      makeBall({ seq: 2, over: 0, ballInOver: 2, runs: 0, batter: "R. Sharma" }),
      makeBall({ seq: 3, over: 0, ballInOver: 3, runs: 0, batter: "R. Sharma" }),
      makeBall({ seq: 4, over: 0, ballInOver: 4, runs: 0, batter: "R. Sharma" }),
      makeBall({ seq: 5, over: 0, ballInOver: 5, runs: 0, batter: "R. Sharma" }),
      makeBall({ seq: 6, over: 0, ballInOver: 6, runs: 0, batter: "R. Sharma" }),
    ];
    expect(generator.planNextBall(match, balls, 7).ball.batter).toBe("Y. Jaiswal");
  });

  it("settles over predictions automatically when innings ends all-out mid-over", async () => {
    const harness = await createTestHarness();
    const fan = await harness.users.create({
      email: "allout@test.com",
      passwordHash: "hash",
      name: "All Out Fan",
      role: "FAN",
    });

    await harness.predictionService.submitPrediction({
      matchId: "demo",
      userId: fan.id,
      innings: 1,
      over: 1,
      bucket: "0-5",
    });

    for (let i = 0; i < 6; i += 1) {
      await harness.simulationService.simulateNextBall("demo", { runs: 1 });
    }
    for (let w = 0; w < 9; w += 1) {
      await harness.simulationService.simulateNextBall("demo", {
        isWicket: true,
        wicketType: "BOWLED",
      });
    }
    await harness.simulationService.simulateNextBall("demo", {
      isWicket: true,
      wicketType: "LBW",
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    const leaderboard = await harness.predictionService.getLeaderboard("demo");
    expect(leaderboard.length).toBe(1);
    expect(leaderboard[0]?.points).toBe(10);
    expect(leaderboard[0]?.exactHits).toBe(1);
  });
});
