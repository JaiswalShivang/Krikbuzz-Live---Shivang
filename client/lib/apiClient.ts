import { API_URL } from "@/lib/config";
import type {
  AuthResponse,
  BallRecord,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
} from "@/types/krikbuzz";

export interface ServerInningsSummary {
  readonly id: string;
  readonly matchId: string;
  readonly innings: number;
  readonly highlights: readonly string[];
  readonly createdAt: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  token?: string | null,
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof (parsed as { error?: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, errorMessage);
  }

  return parsed as T;
}

export const apiClient = {
  signup(payload: { email: string; password: string; name: string }) {
    return requestJson<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return requestJson<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getMatches() {
    return requestJson<{ matches: MatchSummary[] }>("/api/matches");
  },

  getBallsSince(matchId: string, since: number) {
    return requestJson<{ balls: BallRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    );
  },

  getInningsSummaries(matchId: string) {
    return requestJson<{ summaries: ServerInningsSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summaries`,
    );
  },

  simulateNextBall(matchId: string, token: string) {
    return requestJson<{
      ball: BallRecord;
      scorecard: MatchSummary["scorecard"];
      wasReset: boolean;
    }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: "POST" },
      token,
    );
  },

  submitPrediction(
    matchId: string,
    payload: { innings: number; over: number; bucket: PredictionBucket },
    token: string,
  ) {
    return requestJson<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token,
    );
  },

  getMyPredictions(matchId: string, token: string) {
    return requestJson<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      undefined,
      token,
    );
  },

  getLeaderboard(matchId: string) {
    return requestJson<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    );
  },

  getChatMessages(matchId: string) {
    return requestJson<{ messages: ChatMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
    );
  },

  sendChatMessage(
    matchId: string,
    text: string,
    token: string,
    clientMsgId?: string,
  ) {
    return requestJson<{ message: ChatMessage }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: "POST",
        body: JSON.stringify(
          clientMsgId ? { text, clientMsgId } : { text },
        ),
      },
      token,
    );
  },

  askMatch(matchId: string, question: string) {
    return requestJson<{ answer: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      {
        method: "POST",
        body: JSON.stringify({ question }),
      },
    );
  },

  getVapidPublicKey() {
    return requestJson<{ enabled: boolean; publicKey: string | null }>(
      "/api/push/vapid-public-key",
    );
  },

  subscribePush(payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    matchId?: string;
  }) {
    return requestJson<{ ok: boolean; enabled: boolean }>(
      "/api/push/subscribe",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  unsubscribePush(endpoint: string) {
    return requestJson<{ ok: boolean }>("/api/push/subscribe", {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    });
  },
};
