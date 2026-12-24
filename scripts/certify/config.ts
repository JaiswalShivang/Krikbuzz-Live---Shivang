import { randomUUID } from "node:crypto";

export interface CertifyConfig {
  readonly apiUrl: string;
  readonly wsUrl: string;
  readonly webUrl: string;
  readonly adminEmail: string;
  readonly adminPassword: string;
  readonly isLocal: boolean;
}

export interface PhaseResult {
  readonly id: string;
  readonly name: string;
  readonly status: "PASS" | "FAIL" | "SKIP";
  readonly durationMs: number;
  readonly summary: string;
  readonly metrics: Readonly<Record<string, string | number>>;
  readonly details: readonly string[];
}

export interface RawBall {
  readonly id: string;
  readonly matchId: string;
  readonly seq: number;
  readonly innings: number;
  readonly over: number;
  readonly ballInOver: number;
  readonly isLegal: boolean;
  readonly runs: number;
  readonly extras: number;
  readonly extraType: string | null;
  readonly isWicket: boolean;
  readonly wicketType: string | null;
  readonly batter: string;
  readonly bowler: string;
  readonly commentary: string | null;
  readonly createdAt: string;
}

export interface MatchScorecard {
  readonly matchId: string;
  readonly status: string;
  readonly currentInnings: number;
  readonly totalOvers: number;
  readonly lastSeq: number;
  readonly battingTeam: string;
  readonly bowlingTeam: string;
  readonly runs: number;
  readonly wickets: number;
  readonly legalBalls: number;
  readonly overs: string;
  readonly runRate: number;
  readonly target: number | null;
  readonly requiredRuns: number | null;
  readonly ballsRemaining: number;
  readonly currentBatter: string | null;
  readonly currentBowler: string | null;
  readonly resultText: string | null;
}

export interface MatchSummary {
  readonly id: string;
  readonly teamA: string;
  readonly teamB: string;
  readonly status: string;
  readonly currentInnings: number;
  readonly totalOvers: number;
  readonly scorecard: MatchScorecard;
}

export function loadCertifyConfig(): CertifyConfig {
  const apiUrl = (
    process.env["API_URL"] ??
    process.env["BASE_URL"] ??
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  const wsUrl = (
    process.env["WS_URL"] ??
    `${apiUrl.replace(/^http/, "ws")}/ws?matchId=demo&since=0`
  );
  const webUrl = (process.env["WEB_URL"] ?? "http://localhost:3000").replace(/\/+$/, "");
  const adminEmail = process.env["ADMIN_EMAIL"] ?? "admin@krikbuzz.live";
  const adminPassword = process.env["ADMIN_PASSWORD"] ?? "Admin@123456";
  const isLocal = apiUrl.includes("localhost") || apiUrl.includes("127.0.0.1");

  return {
    apiUrl,
    wsUrl,
    webUrl,
    adminEmail,
    adminPassword,
    isLocal,
  };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx] ?? 0;
}

export function buildWsUrl(baseWsUrl: string, since: number): string {
  const parsed = new URL(baseWsUrl);
  parsed.searchParams.set("matchId", "demo");
  parsed.searchParams.set("since", String(since));
  return parsed.toString();
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@certify.krikbuzz.live`;
}

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

export async function apiJson<T = Record<string, unknown>>(
  apiUrl: string,
  path: string,
  options?: {
    method?: string;
    token?: string;
    body?: unknown;
  },
): Promise<{ status: number; headers: Headers; data: T }> {
  const headers: Record<string, string> = {};
  if (options?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options?.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${apiUrl}${path}`, {
    method: options?.method ?? "GET",
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: T;
  try {
    data = (text ? JSON.parse(text) : {}) as T;
  } catch {
    data = { raw: text } as T;
  }

  return { status: res.status, headers: res.headers, data };
}

export async function signupFan(
  apiUrl: string,
  prefix: string,
): Promise<{ token: string; userId: string; name: string; email: string }> {
  const email = uniqueEmail(prefix);
  const name = `Cert ${prefix}`;
  const res = await apiJson<{
    token: string;
    user: { id: string; name: string; email: string; role: string };
  }>(apiUrl, "/api/auth/signup", {
    method: "POST",
    body: { email, password: "CertPassword!2026", name },
  });
  assert(res.status === 201, `Signup failed for ${email}: status ${res.status}`);
  assert(res.data.user.role === "FAN", `Expected FAN role, got ${res.data.user.role}`);
  return {
    token: res.data.token,
    userId: res.data.user.id,
    name: res.data.user.name,
    email,
  };
}

export async function loginUser(
  apiUrl: string,
  email: string,
  password: string,
): Promise<{ token: string; userId: string; role: string }> {
  const res = await apiJson<{
    token: string;
    user: { id: string; role: string };
  }>(apiUrl, "/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  assert(res.status === 200, `Login failed for ${email}: status ${res.status}`);
  return {
    token: res.data.token,
    userId: res.data.user.id,
    role: res.data.user.role,
  };
}
