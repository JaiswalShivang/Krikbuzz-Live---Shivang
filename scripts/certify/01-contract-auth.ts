import {
  apiJson,
  assert,
  loginUser,
  uniqueEmail,
  type CertifyConfig,
  type PhaseResult,
  type RawBall,
} from "./config.js";

export async function runPhaseAContractAndAuth(
  config: CertifyConfig,
): Promise<PhaseResult> {
  const startedAt = Date.now();
  const details: string[] = [];

  const instanceCounts = new Map<string, number>();
  for (let i = 0; i < 20; i += 1) {
    const res = await apiJson<{ status: string }>(config.apiUrl, "/api/health");
    assert(res.status === 200, `GET /api/health returned ${res.status}`);
    assert(res.data.status === "ok", `Unexpected health body: ${JSON.stringify(res.data)}`);
    const instanceId = res.headers.get("x-instance-id") ?? "missing";
    instanceCounts.set(instanceId, (instanceCounts.get(instanceId) ?? 0) + 1);
  }
  const instances = Array.from(instanceCounts.entries())
    .map(([k, v]) => `${k}:${v}`)
    .join(", ");
  details.push(`Health 20/20 passed across instances: ${instances}`);
  if (config.isLocal) {
    assert(
      instanceCounts.has("api-1") && instanceCounts.has("api-2"),
      `Expected both api-1 and api-2 in X-Instance-Id, got: ${instances}`,
    );
  }

  const fanEmail = uniqueEmail("phase-a");
  const fanPassword = "StrongPassword!123";
  const signup = await apiJson<{
    token: string;
    user: { id: string; role: string; email: string };
  }>(config.apiUrl, "/api/auth/signup", {
    method: "POST",
    body: {
      email: fanEmail,
      password: fanPassword,
      name: "Phase A Fan",
      role: "admin",
    },
  });
  assert(signup.status === 201, `Signup expected 201, got ${signup.status}`);
  assert(signup.data.user.role === "FAN", `Expected FAN role (privilege escalation blocked), got ${signup.data.user.role}`);
  assert(typeof signup.data.token === "string" && signup.data.token.length > 20, "Missing JWT token");

  const dup = await apiJson(config.apiUrl, "/api/auth/signup", {
    method: "POST",
    body: { email: fanEmail, password: fanPassword, name: "Phase A Fan" },
  });
  assert(dup.status === 409 || dup.status === 400, `Duplicate signup expected 409/400, got ${dup.status}`);

  const fanLogin = await loginUser(config.apiUrl, fanEmail, fanPassword);
  assert(fanLogin.role === "FAN", `FAN login returned role ${fanLogin.role}`);

  const adminLogin = await loginUser(
    config.apiUrl,
    config.adminEmail,
    config.adminPassword,
  );
  assert(adminLogin.role === "ADMIN", `ADMIN login returned role ${adminLogin.role}`);
  details.push("Signup, duplicate 409, FAN login, and ADMIN login verified");

  const unauthPred = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    body: { innings: 1, over: 4, bucket: "6-10" },
  });
  assert(unauthPred.status === 401, `Unauth /predictions expected 401, got ${unauthPred.status}`);

  const unauthChat = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
    method: "POST",
    body: { text: "hello" },
  });
  assert(unauthChat.status === 401, `Unauth /chat expected 401, got ${unauthChat.status}`);

  const unauthSim = await apiJson(config.apiUrl, "/api/matches/demo/simulate", {
    method: "POST",
  });
  assert(unauthSim.status === 401, `Unauth /simulate expected 401, got ${unauthSim.status}`);

  const tamperedToken = `${fanLogin.token.slice(0, -4)}zzzz`;
  const tamperedRes = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
    method: "POST",
    token: tamperedToken,
    body: { text: "tampered" },
  });
  assert(tamperedRes.status === 401, `Tampered JWT expected 401, got ${tamperedRes.status}`);

  const fanSim = await apiJson(config.apiUrl, "/api/matches/demo/simulate", {
    method: "POST",
    token: fanLogin.token,
  });
  assert(fanSim.status === 403, `FAN /simulate expected 403, got ${fanSim.status}`);

  const beforeBalls = await apiJson<{ balls: RawBall[] }>(
    config.apiUrl,
    "/api/matches/demo/balls?since=0",
  );
  const seqBefore = beforeBalls.data.balls.at(-1)?.seq ?? 0;

  const adminSim = await apiJson<{ ball?: RawBall }>(
    config.apiUrl,
    "/api/matches/demo/simulate",
    { method: "POST", token: adminLogin.token },
  );
  assert(adminSim.status === 200, `ADMIN /simulate expected 200, got ${adminSim.status}`);
  assert(
    adminSim.data.ball !== undefined && adminSim.data.ball.seq !== seqBefore,
    "ADMIN simulate did not advance ball seq",
  );
  details.push(`RBAC verified: FAN=403, ADMIN=200 (seq ${seqBefore} -> ${adminSim.data.ball.seq})`);

  const invalidBucket = await apiJson(config.apiUrl, "/api/matches/demo/predictions", {
    method: "POST",
    token: fanLogin.token,
    body: { innings: 1, over: 4, bucket: "20+" },
  });
  assert(
    invalidBucket.status === 400,
    `Invalid bucket expected 400, got ${invalidBucket.status}`,
  );

  const emptyChat = await apiJson(config.apiUrl, "/api/matches/demo/chat", {
    method: "POST",
    token: fanLogin.token,
    body: { text: "   " },
  });
  assert(
    emptyChat.status === 400 || emptyChat.status === 422,
    `Empty chat expected 400/422, got ${emptyChat.status}`,
  );

  const rawMalformed = await fetch(`${config.apiUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{bad json",
  });
  assert(
    rawMalformed.status >= 400 && rawMalformed.status < 500,
    `Malformed JSON expected 4xx, got ${rawMalformed.status}`,
  );
  details.push("Validation & malformed JSON returned clean 4xx (zero 500s)");

  return {
    id: "PHASE A",
    name: "API Contract & M1 Auth/RBAC",
    status: "PASS",
    durationMs: Date.now() - startedAt,
    summary: `All contract, JWT, RBAC, and validation assertions passed (${instances})`,
    metrics: {
      healthChecks: "20/20",
      instances,
      fanSimulateStatus: 403,
      adminSimulateStatus: 200,
    },
    details,
  };
}
