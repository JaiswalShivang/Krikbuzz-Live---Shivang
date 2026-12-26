import { hostname } from "node:os";

export type LlmProviderType = "auto" | "gemini" | "groq";

export interface AppConfig {
  readonly port: number;
  readonly nodeEnv: string;
  readonly instanceId: string;
  readonly databaseUrl: string;
  readonly redisUrl: string;
  readonly frontendUrls: readonly string[];
  readonly jwtSecret: string;
  readonly jwtExpiresIn: string;
  readonly adminEmail: string;
  readonly adminPassword: string;
  readonly adminName: string;
  readonly runSimulator: boolean;
  readonly runSeed: boolean;
  readonly simulatorIntervalMs: number;
  readonly ballCacheLimit: number;
  readonly maxWsConnections: number;
  readonly wsPath: string;
  readonly wsHeartbeatIntervalMs: number;
  readonly wsMaxPayloadBytes: number;
  readonly llmApiKey: string | null;
  readonly llmProvider: LlmProviderType;
  readonly llmModel: string | null;
  readonly llmSecondaryModel?: string | null;
  readonly llmFallbackApiKey: string | null;
  readonly llmFallbackProvider: LlmProviderType;
  readonly llmFallbackModel: string | null;
  readonly groqModels?: readonly string[];
  readonly chatRateLimitMax: number;
  readonly chatRateLimitWindowMs: number;
  readonly authRateLimitMax: number;
  readonly authRateLimitWindowMs: number;
  readonly vapidPublicKey?: string | null;
  readonly vapidPrivateKey?: string | null;
  readonly vapidSubject?: string;
}

function parseFrontendUrls(raw: string | undefined): readonly string[] {
  if (!raw || raw.trim() === "") {
    return ["http://localhost:3000"];
  }
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

function parseLlmProvider(raw: string | undefined): LlmProviderType {
  const normalized = (raw ?? "auto").trim().toLowerCase();
  if (normalized === "gemini" || normalized === "groq") {
    return normalized;
  }
  return "auto";
}

export function loadConfig(): AppConfig {
  const databaseUrl = process.env["DATABASE_URL"];
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const jwtSecret = process.env["JWT_SECRET"];
  if (!jwtSecret || jwtSecret.trim().length < 16) {
    throw new Error("JWT_SECRET must be set and at least 16 characters long");
  }

  const rawLlmKey =
    process.env["LLM_API_KEY"]?.trim() || process.env["GEMINI_API_KEY"]?.trim();
  const rawLlmModel = process.env["LLM_MODEL"]?.trim();
  const rawSecondaryModel = process.env["LLM_SECONDARY_MODEL"]?.trim();
  const rawFallbackKey =
    process.env["LLM_FALLBACK_API_KEY"]?.trim() ||
    process.env["GROQ_API_KEY"]?.trim();
  const rawFallbackModel = process.env["LLM_FALLBACK_MODEL"]?.trim();
  const rawGroqModels = process.env["GROQ_MODELS"]?.trim();
  const parsedGroqModels = (
    rawGroqModels && rawGroqModels.length > 0
      ? rawGroqModels.split(",")
      : ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "openai/gpt-oss-120b"]
  )
    .map((m) => m.trim())
    .filter((m) => m.length > 0);

  return {
    port: parsePositiveInt(process.env["PORT"], 4000),
    nodeEnv: process.env["NODE_ENV"] ?? "development",
    instanceId: process.env["INSTANCE_ID"] ?? hostname(),
    databaseUrl,
    redisUrl: process.env["REDIS_URL"] ?? "redis://localhost:6379",
    frontendUrls: parseFrontendUrls(process.env["FRONTEND_URL"]),
    jwtSecret,
    jwtExpiresIn: process.env["JWT_EXPIRES_IN"] ?? "7d",
    adminEmail: (process.env["ADMIN_EMAIL"] ?? "admin@krikbuzz.live")
      .trim()
      .toLowerCase(),
    adminPassword: process.env["ADMIN_PASSWORD"] ?? "Admin@123456",
    adminName: process.env["ADMIN_NAME"] ?? "Krikbuzz Admin",
    runSimulator:
      process.env["SIMULATOR_ENABLED"] === "true" ||
      process.env["RUN_SIMULATOR"] === "true",
    runSeed: process.env["RUN_SEED"] === "true",
    simulatorIntervalMs: parsePositiveInt(
      process.env["SIMULATOR_INTERVAL_MS"],
      2500,
    ),
    ballCacheLimit: parsePositiveInt(process.env["BALL_CACHE_LIMIT"], 250),
    maxWsConnections: parsePositiveInt(process.env["MAX_WS_CONNECTIONS"], 5000),
    wsPath: "/ws",
    wsHeartbeatIntervalMs: parsePositiveInt(
      process.env["WS_HEARTBEAT_INTERVAL_MS"],
      30000,
    ),
    wsMaxPayloadBytes: parsePositiveInt(
      process.env["WS_MAX_PAYLOAD_BYTES"],
      64 * 1024,
    ),
    llmApiKey: rawLlmKey && rawLlmKey.length > 0 ? rawLlmKey : null,
    llmProvider: parseLlmProvider(process.env["LLM_PROVIDER"]),
    llmModel: rawLlmModel && rawLlmModel.length > 0 ? rawLlmModel : null,
    llmSecondaryModel:
      rawSecondaryModel && rawSecondaryModel.length > 0
        ? rawSecondaryModel
        : "gemini-2.5-flash-lite",
    llmFallbackApiKey:
      rawFallbackKey && rawFallbackKey.length > 0 ? rawFallbackKey : null,
    llmFallbackProvider: parseLlmProvider(process.env["LLM_FALLBACK_PROVIDER"]),
    llmFallbackModel:
      rawFallbackModel && rawFallbackModel.length > 0 ? rawFallbackModel : null,
    groqModels: parsedGroqModels,
    chatRateLimitMax: parsePositiveInt(process.env["CHAT_RATE_LIMIT_MAX"], 5),
    chatRateLimitWindowMs: parsePositiveInt(
      process.env["CHAT_RATE_LIMIT_WINDOW_MS"],
      10000,
    ),
    authRateLimitMax: parsePositiveInt(process.env["AUTH_RATE_LIMIT_MAX"], 30),
    authRateLimitWindowMs: parsePositiveInt(
      process.env["AUTH_RATE_LIMIT_WINDOW_MS"],
      60000,
    ),
    vapidPublicKey: process.env["VAPID_PUBLIC_KEY"]?.trim() || null,
    vapidPrivateKey: process.env["VAPID_PRIVATE_KEY"]?.trim() || null,
    vapidSubject:
      process.env["VAPID_SUBJECT"]?.trim() || "mailto:admin@krikbuzz.live",
  };
}
