import {
  apiJson,
  assert,
  loginUser,
  signupFan,
  sleep,
  type CertifyConfig,
  type MatchSummary,
  type PhaseResult,
  type RawBall,
} from "./config.js";

function bucketForRuns(runs: number): "0-5" | "6-10" | "11+" {
  if (runs <= 5) {
    return "0-5";
  }
  if (runs <= 10) {
    return "6-10";
  }
  return "11+";
}

function expectedPoints(
  predicted: "0-5" | "6-10" | "11+",
  actual: "0-5" | "6-10" | "11+",
): number {
  const order = ["0-5", "6-10", "11+"] as const;
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actual));
  if (diff === 0) {
    return 10;
  }
  if (diff === 1) {
    return 3;
  }
  return 0;
}

export async function runPhaseDPredictionsRace(
  config: CertifyConfig,
): Promise<PhaseResult> {
  const startedAt = Date.now();
  const details: string[] = [];

  const admin = await loginUser(config.apiUrl, config.adminEmail, config.adminPassword);
  const fans = await Promise.all(
    Array.from({ length: 10 }, (_, idx) => signupFan(config.apiUrl, `pred-${idx + 1}`)),
  );

  const findOpenOver = async (): Promise<{
    innings: number;
    over: number;
    currentOver: number;
  }> => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const mRes = await apiJson<{ matches: MatchSummary[] }>(config.apiUrl, "/api/matches");
      const demo = mRes.data.matches.find((m) => m.id === "demo");
      assert(demo !== undefined, "demo match missing");
      const currentInnings = demo.scorecard.currentInnings;
      const currentOver = Math.floor(demo.scorecard.legalBalls / 6);
      const hasBallInCurrentOver = demo.scorecard.legalBalls % 6 > 0;
      if (hasBallInCurrentOver && currentOver + 1 < demo.totalOvers) {
        return { innings: currentInnings, over: currentOver + 1, currentOver };
      }
      await apiJson(config.apiUrl, "/api/matches/demo/simulate", {
        method: "POST",
        token: admin.token,
      });
      await sleep(300);
    }
    throw new Error("Could not find an upcoming open over after advancing match");
  };

  const target = await findOpenOver();
  details.push(`Selected open target: innings=${target.innings} over=${target.over} (1-indexed Over ${target.over + 1})`);

  const raceResults = await Promise.all(
    Array.from({ length: 10 }, () =>
      apiJson(config.apiUrl, "/api/matches/demo/predictions", {
        method: "POST",
        token: fans[0]!.token,
        body: { innings: target.innings, over: target.over, bucket: "6-10" },
      }),
    ),
  );
  const race201s = raceResults.filter((r) => r.status === 201).length;
  const raceRejected = raceResults.filter((r) => r.status === 409 || r.status === 400).length;
  assert(
    race201s === 1 && raceRejected === 9,
    `Double-prediction race failed: 201=${race201s}, rejected=${raceRejected}, statuses=${raceResults.map((r) => r.status).join(",")}`,
  );
  details.push(`10x concurrent race: exactly 1 succeeded (201) and 9 rejected (409/400)`);

  const lockedAttempt = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    token: fans[1]!.token,
    body: { innings: target.innings, over: target.currentOver, bucket: "0-5" },
  });
  assert(
    lockedAttempt.status === 400 || lockedAttempt.status === 409,
    `Locked over expected 400/409, got ${lockedAttempt.status}`,
  );
  details.push(`Locked active over rejected with HTTP ${lockedAttempt.status}`);

  const f1 = fans[1]!;
  const f2 = fans[2]!;
  const f3 = fans[3]!;
  const p1 = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    token: f1.token,
    body: { innings: target.innings, over: target.over, bucket: "0-5" },
  });
  const p2 = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    token: f2.token,
    body: { innings: target.innings, over: target.over, bucket: "6-10" },
  });
  const p3 = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    token: f3.token,
    body: { innings: target.innings, over: target.over, bucket: "11+" },
  });
  assert(p1.status === 201 && p2.status === 201 && p3.status === 201, "Setup predictions failed");

  for (let i = 0; i < 16; i += 1) {
    const bRes = await apiJson<{ balls: RawBall[] }>(
      config.apiUrl,
      "/api/matches/demo/balls?since=0",
    );
    const overLegal = bRes.data.balls.filter(
      (b) => b.innings === target.innings && b.over === target.over && b.isLegal,
    ).length;
    if (overLegal >= 6) {
      break;
    }
    await apiJson(config.apiUrl, "/api/matches/demo/simulate", {
      method: "POST",
      token: admin.token,
    });
    await sleep(250);
  }
  await sleep(600);

  const finalBalls = await apiJson<{ balls: RawBall[] }>(
    config.apiUrl,
    "/api/matches/demo/balls?since=0",
  );
  const overBalls = finalBalls.data.balls.filter(
    (b) => b.innings === target.innings && b.over === target.over,
  );
  const overRuns = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const actualBucket = bucketForRuns(overRuns);

  const boardRes = await apiJson<{
    leaderboard: Array<{ userId: string; points: number }>;
  }>(config.apiUrl, "/api/matches/demo/leaderboard");
  assert(boardRes.status === 200, `Leaderboard returned ${boardRes.status}`);
  const scoreMap = new Map(
    boardRes.data.leaderboard.map((row) => [row.userId, row.points]),
  );

  assert(
    scoreMap.get(f1.userId) === expectedPoints("0-5", actualBucket),
    `f1 score mismatch for actual=${actualBucket}: got ${scoreMap.get(f1.userId)}`,
  );
  assert(
    scoreMap.get(f2.userId) === expectedPoints("6-10", actualBucket),
    `f2 score mismatch for actual=${actualBucket}: got ${scoreMap.get(f2.userId)}`,
  );
  assert(
    scoreMap.get(f3.userId) === expectedPoints("11+", actualBucket),
    `f3 score mismatch for actual=${actualBucket}: got ${scoreMap.get(f3.userId)}`,
  );
  details.push(
    `Scoring exact for over runs=${overRuns} (${actualBucket}): 0-5=${scoreMap.get(f1.userId)}pts, 6-10=${scoreMap.get(f2.userId)}pts, 11+=${scoreMap.get(f3.userId)}pts`,
  );

  return {
    id: "PHASE D",
    name: "M4 Predictions Race & Scoring",
    status: "PASS",
    durationMs: Date.now() - startedAt,
    summary: `10x double-prediction race passed (1×201, 9×409), lock enforced, scoring exact (${actualBucket})`,
    metrics: {
      race201s,
      raceRejected,
      lockedStatus: lockedAttempt.status,
      overRuns,
      actualBucket,
    },
    details,
  };
}
