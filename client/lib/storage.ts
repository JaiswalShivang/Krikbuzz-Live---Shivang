import type { BallRecord, MatchScorecard, User } from "@/types/krikbuzz";

const AUTH_KEY = "krikbuzz:auth";
const ALERTS_KEY = "krikbuzz:wicket_alerts";

export interface MatchSnapshot {
  readonly scorecard: MatchScorecard | null;
  readonly balls: readonly BallRecord[];
  readonly lastSeq: number;
}

export interface StoredAuth {
  readonly token: string;
  readonly user: User;
}

function snapshotKey(matchId: string): string {
  return `krikbuzz:snapshot:${matchId}`;
}

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadMatchSnapshot(matchId = "demo"): MatchSnapshot | null {
  if (!canUseStorage()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(snapshotKey(matchId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as MatchSnapshot;
    if (!Array.isArray(parsed.balls)) {
      return null;
    }
    if (parsed.scorecard && parsed.scorecard.matchId !== matchId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveMatchSnapshot(snapshot: MatchSnapshot, matchId = "demo"): void {
  if (!canUseStorage()) {
    return;
  }
  try {
    const trimmed: MatchSnapshot = {
      scorecard: snapshot.scorecard,
      balls: snapshot.balls.slice(-40),
      lastSeq: snapshot.lastSeq,
    };
    window.localStorage.setItem(snapshotKey(matchId), JSON.stringify(trimmed));
  } catch {
    return;
  }
}

export function loadStoredAuth(): StoredAuth | null {
  if (!canUseStorage()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as StoredAuth;
    if (!parsed.token || !parsed.user?.id) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: StoredAuth | null): void {
  if (!canUseStorage()) {
    return;
  }
  try {
    if (!auth) {
      window.localStorage.removeItem(AUTH_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  } catch {
    return;
  }
}

export function loadWicketAlertsPref(): boolean {
  if (!canUseStorage()) {
    return false;
  }
  return window.localStorage.getItem(ALERTS_KEY) === "true";
}

export function saveWicketAlertsPref(enabled: boolean): void {
  if (!canUseStorage()) {
    return;
  }
  window.localStorage.setItem(ALERTS_KEY, enabled ? "true" : "false");
}

function lastSeenChatKey(matchId: string): string {
  return `krikbuzz:last_seen_chat:${matchId}`;
}

export function loadLastSeenChatTs(matchId = "demo"): number {
  if (!canUseStorage()) {
    return 0;
  }
  try {
    const raw = window.localStorage.getItem(lastSeenChatKey(matchId));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveLastSeenChatTs(ts: number, matchId = "demo"): void {
  if (!canUseStorage()) {
    return;
  }
  try {
    if (ts <= 0) {
      window.localStorage.removeItem(lastSeenChatKey(matchId));
      return;
    }
    window.localStorage.setItem(lastSeenChatKey(matchId), String(ts));
  } catch {
    return;
  }
}
