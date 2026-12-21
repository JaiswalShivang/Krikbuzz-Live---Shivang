import type { BallRecord, MatchScorecard, User } from "@/types/krikbuzz";

const SNAPSHOT_KEY = "krikbuzz:snapshot:demo";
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

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadMatchSnapshot(): MatchSnapshot | null {
  if (!canUseStorage()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as MatchSnapshot;
    if (!Array.isArray(parsed.balls)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveMatchSnapshot(snapshot: MatchSnapshot): void {
  if (!canUseStorage()) {
    return;
  }
  try {
    const trimmed: MatchSnapshot = {
      scorecard: snapshot.scorecard,
      balls: snapshot.balls.slice(-30),
      lastSeq: snapshot.lastSeq,
    };
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(trimmed));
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
