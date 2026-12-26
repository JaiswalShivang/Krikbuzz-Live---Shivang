"use client";

import { create } from "zustand";
import type { RecapSummary } from "@/lib/formatHelpers";
import type { MatchFormatId } from "@/lib/matchFormats";
import {
  loadLastSeenChatTs,
  loadMatchSnapshot,
  loadStoredAuth,
  loadWicketAlertsPref,
  saveLastSeenChatTs,
  saveMatchSnapshot,
  saveStoredAuth,
  saveWicketAlertsPref,
} from "@/lib/storage";
import type {
  ActiveTab,
  AskExchange,
  BallRecord,
  ChatMessage,
  ConnectionStatus,
  EventFlashKind,
  InningsSummary,
  LeaderboardEntry,
  MatchScorecard,
  MatchSummary,
  PredictionRecord,
  User,
} from "@/types/krikbuzz";

interface MatchState {
  readonly activeMatchId: string;
  readonly matches: readonly MatchSummary[];
  readonly matchTitle: string;
  readonly teamA: string;
  readonly teamB: string;
  readonly totalOvers: number;
  readonly balls: readonly BallRecord[];
  readonly scorecard: MatchScorecard | null;
  readonly lastSeq: number;
  readonly displayedScorecard: MatchScorecard | null;
  readonly displayedLastSeq: number;
  readonly pendingScorecardsBySeq: Readonly<Record<number, MatchScorecard | null>>;
  readonly revealHoldActive: boolean;
  readonly connectionStatus: ConnectionStatus;
  readonly wsLatencyMs: number | null;
  readonly serverInstanceId: string | null;
  readonly replayedCount: number;
  readonly syncToast: string | null;
  readonly recapSummary: RecapSummary | null;
  readonly chat: readonly ChatMessage[];
  readonly unreadChatCount: number;
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly inningsSummaries: readonly InningsSummary[];
  readonly predictionsByKey: Readonly<Record<string, PredictionRecord>>;
  readonly askHistory: readonly AskExchange[];
  readonly activeTab: ActiveTab;
  readonly eventFlash: EventFlashKind;
  readonly eventFlashKey: number;
  readonly user: User | null;
  readonly token: string | null;
  readonly authModalOpen: boolean;
  readonly authModalReason: string | null;
  readonly wicketAlertsEnabled: boolean;
  readonly offlineCountdown: number;
  readonly hydrated: boolean;
  readonly selectedMatchId: MatchFormatId;

  hydrateFromStorage: () => void;
  setSelectedMatchId: (id: MatchFormatId) => void;
  setMatches: (matches: readonly MatchSummary[]) => void;
  selectMatch: (newMatchId: string, nextTab?: ActiveTab) => void;
  setMatchMeta: (match: MatchSummary) => void;
  setChatMessages: (messages: readonly ChatMessage[]) => void;
  setInningsSummaries: (summaries: readonly InningsSummary[]) => void;
  setPredictions: (predictions: readonly PredictionRecord[]) => void;
  ingestBall: (
    ball: BallRecord,
    scorecard: MatchScorecard | null,
    options: { isLive: boolean; replaying: boolean },
  ) => void;
  ingestReplayBatch: (
    entries: readonly {
      readonly ball: BallRecord;
      readonly scorecard: MatchScorecard | null;
    }[],
  ) => void;
  mergeHistoryBalls: (balls: readonly BallRecord[]) => void;
  applyCommentaryPatch: (seq: number, commentary: string) => void;
  clearPendingCommentary: (seq: number) => void;
  setRevealHoldActive: (active: boolean) => void;
  revealBall: (seq: number) => void;
  handleMatchReset: () => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setWsLatencyMs: (ms: number | null) => void;
  setServerInstanceId: (id: string | null) => void;
  setReplaySummary: (
    replayedCount: number,
    fromSeq: number | null,
    toSeq: number | null,
    showToast: boolean,
  ) => void;
  dismissSyncToast: () => void;
  setRecapSummary: (summary: RecapSummary | null) => void;
  dismissRecapSummary: () => void;
  addChatMessage: (message: ChatMessage) => void;
  setLeaderboard: (entries: readonly LeaderboardEntry[]) => void;
  addInningsSummary: (summary: InningsSummary) => void;
  recordPrediction: (prediction: PredictionRecord) => void;
  addAskExchange: (exchange: AskExchange) => void;
  setActiveTab: (tab: ActiveTab) => void;
  clearEventFlash: () => void;
  setAuth: (token: string, user: User) => void;
  clearAuth: () => void;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  setWicketAlertsEnabled: (enabled: boolean) => void;
  setOfflineCountdown: (seconds: number) => void;
}

function predictionKey(innings: number, over: number): string {
  return `${innings}:${over}`;
}

function messageTimestamp(msg: ChatMessage): number {
  const parsed = Date.parse(msg.createdAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function countUnreadMessages(
  messages: readonly ChatMessage[],
  lastSeenTs: number,
  currentUserId: string | null,
): number {
  let count = 0;
  for (const msg of messages) {
    if (currentUserId && msg.userId === currentUserId) {
      continue;
    }
    if (messageTimestamp(msg) > lastSeenTs) {
      count += 1;
    }
  }
  return count;
}

function maxMessageTimestamp(messages: readonly ChatMessage[]): number {
  let maxTs = 0;
  for (const msg of messages) {
    const ts = messageTimestamp(msg);
    if (ts > maxTs) {
      maxTs = ts;
    }
  }
  return maxTs;
}

export const useMatchStore = create<MatchState>((set) => ({
  activeMatchId: "demo",
  matches: [],
  matchTitle: "Krikbuzz Cup · Match 1",
  teamA: "IND",
  teamB: "AUS",
  totalOvers: 5,
  balls: [],
  scorecard: null,
  lastSeq: 0,
  displayedScorecard: null,
  displayedLastSeq: 0,
  pendingScorecardsBySeq: {},
  revealHoldActive: false,
  connectionStatus: "RECONNECTING",
  wsLatencyMs: null,
  serverInstanceId: null,
  replayedCount: 0,
  syncToast: null,
  recapSummary: null,
  chat: [],
  unreadChatCount: 0,
  leaderboard: [],
  inningsSummaries: [],
  predictionsByKey: {},
  askHistory: [],
  activeTab: "LIVE FEED",
  eventFlash: null,
  eventFlashKey: 0,
  user: null,
  token: null,
  authModalOpen: false,
  authModalReason: null,
  wicketAlertsEnabled: false,
  offlineCountdown: 0,
  hydrated: false,
  selectedMatchId: "demo-5ov",

  setSelectedMatchId: (id) => {
    set({ selectedMatchId: id });
  },

  setMatches: (matches) => {
    set((state) => {
      const active = matches.find((m) => m.id === state.activeMatchId);
      if (!active) {
        return { matches };
      }
      return {
        matches,
        matchTitle: active.title,
        teamA: active.teamA,
        teamB: active.teamB,
        totalOvers: active.totalOvers,
      };
    });
  },

  selectMatch: (newMatchId, nextTab) => {
    set((state) => {
      const isSame = state.activeMatchId === newMatchId;
      if (isSame) {
        return nextTab ? { activeTab: nextTab } : state;
      }

      const known = state.matches.find((m) => m.id === newMatchId);
      return {
        activeMatchId: newMatchId,
        selectedMatchId: "demo-5ov",
        matchTitle: known?.title ?? newMatchId,
        teamA: known?.teamA ?? "IND",
        teamB: known?.teamB ?? "AUS",
        totalOvers: known?.totalOvers ?? 5,
        balls: [],
        scorecard: known?.scorecard ?? null,
        lastSeq: 0,
        displayedScorecard: known?.scorecard ?? null,
        displayedLastSeq: 0,
        pendingScorecardsBySeq: {},
        connectionStatus: "RECONNECTING",
        wsLatencyMs: null,
        replayedCount: 0,
        syncToast: null,
        recapSummary: null,
        chat: [],
        unreadChatCount: 0,
        leaderboard: [],
        inningsSummaries: [],
        predictionsByKey: {},
        askHistory: [],
        eventFlash: null,
        offlineCountdown: 0,
        activeTab: nextTab ?? "LIVE FEED",
      };
    });
  },

  hydrateFromStorage: () => {
    const auth = loadStoredAuth();
    const wicketAlertsEnabled = loadWicketAlertsPref();

    set((state) => {
      const snapshot = loadMatchSnapshot(state.activeMatchId);
      return {
        balls: snapshot?.balls ?? [],
        scorecard: snapshot?.scorecard ?? null,
        lastSeq: snapshot?.lastSeq ?? 0,
        displayedScorecard: snapshot?.scorecard ?? null,
        displayedLastSeq: snapshot?.lastSeq ?? 0,
        pendingScorecardsBySeq: {},
        user: auth?.user ?? null,
        token: auth?.token ?? null,
        wicketAlertsEnabled,
        hydrated: true,
      };
    });
  },

  setMatchMeta: (match) => {
    set((state) => {
      if (match.id !== state.activeMatchId) {
        return state;
      }
      const nextLastSeq = Math.max(state.lastSeq, match.scorecard.lastSeq);
      const nextScorecard =
        !state.scorecard || match.scorecard.lastSeq >= state.scorecard.lastSeq
          ? match.scorecard
          : state.scorecard;

      saveMatchSnapshot(
        {
          scorecard: nextScorecard,
          balls: state.balls,
          lastSeq: nextLastSeq,
        },
        state.activeMatchId,
      );

      return {
        matchTitle: match.title,
        teamA: match.teamA,
        teamB: match.teamB,
        totalOvers: match.totalOvers,
        scorecard: nextScorecard,
        displayedScorecard:
          state.displayedScorecard === null ||
          Object.keys(state.pendingScorecardsBySeq).length === 0
            ? nextScorecard
            : state.displayedScorecard,
        displayedLastSeq:
          Object.keys(state.pendingScorecardsBySeq).length === 0
            ? nextLastSeq
            : state.displayedLastSeq,
      };
    });
  },

  setChatMessages: (messages) => {
    set((state) => {
      const byId = new Map<string, ChatMessage>();
      for (const msg of messages) {
        byId.set(msg.id, msg);
      }
      for (const existing of state.chat) {
        if (existing.matchId === state.activeMatchId && !byId.has(existing.id)) {
          byId.set(existing.id, existing);
        }
      }
      const merged = Array.from(byId.values())
        .sort((a, b) => messageTimestamp(a) - messageTimestamp(b))
        .slice(-120);

      if (state.activeTab === "CHAT") {
        const latest = maxMessageTimestamp(merged);
        if (latest > 0) {
          saveLastSeenChatTs(latest, state.activeMatchId);
        }
        return { chat: merged, unreadChatCount: 0 };
      }

      const lastSeen = loadLastSeenChatTs(state.activeMatchId);
      const unreadChatCount = countUnreadMessages(
        merged,
        lastSeen,
        state.user?.id ?? null,
      );
      return { chat: merged, unreadChatCount };
    });
  },

  setInningsSummaries: (summaries) => {
    set({
      inningsSummaries: [...summaries].sort((a, b) => a.innings - b.innings),
    });
  },

  setPredictions: (predictions) => {
    const map: Record<string, PredictionRecord> = {};
    for (const p of predictions) {
      map[predictionKey(p.innings, p.over)] = p;
    }
    set({ predictionsByKey: map });
  },

  ingestBall: (ball, scorecard, options) => {
    set((state) => {
      if (ball.matchId !== state.activeMatchId) {
        return state;
      }
      const existing = state.balls.find((entry) => entry.seq === ball.seq);
      const rolledOverFromInnings2 =
        ball.innings === 1 &&
        state.balls.some((entry) => entry.innings === 2 && entry.seq < ball.seq);
      const isNewMatchLoop =
        (existing !== undefined && existing.id !== ball.id) ||
        rolledOverFromInnings2;
      const baseBalls = isNewMatchLoop ? [] : state.balls;

      const nextBall: BallRecord = {
        ...ball,
        commentaryPending: options.isLive && !options.replaying,
      };

      const nextBalls =
        !isNewMatchLoop && existing
          ? baseBalls.map((entry) =>
              entry.seq === ball.seq ? { ...entry, ...ball } : entry,
            )
          : [...baseBalls, nextBall].sort((a, b) => a.seq - b.seq).slice(-120);

      const nextLastSeq = isNewMatchLoop
        ? ball.seq
        : Math.max(state.lastSeq, ball.seq);
      const nextScorecard = scorecard ?? state.scorecard;

      saveMatchSnapshot(
        {
          scorecard: nextScorecard,
          balls: nextBalls,
          lastSeq: nextLastSeq,
        },
        state.activeMatchId,
      );

      const shouldHold =
        options.isLive &&
        !options.replaying &&
        !isNewMatchLoop &&
        state.revealHoldActive &&
        !existing;

      let nextDisplayedLastSeq = isNewMatchLoop
        ? ball.seq
        : Math.max(state.displayedLastSeq, nextLastSeq);
      let nextDisplayedScorecard: MatchScorecard | null = nextScorecard;
      let nextPending: Record<number, MatchScorecard | null> = {};
      let eventFlash = state.eventFlash;
      let eventFlashKey = state.eventFlashKey;

      if (shouldHold) {
        const pendingKeys = Object.keys(state.pendingScorecardsBySeq)
          .map(Number)
          .filter((k) => Number.isFinite(k) && k < ball.seq)
          .sort((a, b) => a - b);

        if (pendingKeys.length > 0) {
          const flushSeq = pendingKeys[pendingKeys.length - 1]!;
          nextDisplayedLastSeq = Math.max(state.displayedLastSeq, flushSeq);
          nextDisplayedScorecard =
            state.pendingScorecardsBySeq[flushSeq] ?? state.displayedScorecard;
        } else {
          nextDisplayedLastSeq = state.displayedLastSeq;
          nextDisplayedScorecard = state.displayedScorecard;
        }

        nextPending = { [ball.seq]: nextScorecard };
      } else if (options.isLive && !options.replaying) {
        if (ball.isWicket) {
          eventFlash = "WICKET";
          eventFlashKey = state.eventFlashKey + 1;
        } else if (ball.runs === 4 || ball.runs === 6) {
          eventFlash = "BOUNDARY";
          eventFlashKey = state.eventFlashKey + 1;
        }
      }

      if (isNewMatchLoop) {
        saveLastSeenChatTs(0, state.activeMatchId);
      }

      return {
        balls: nextBalls,
        scorecard: nextScorecard,
        lastSeq: nextLastSeq,
        displayedScorecard: nextDisplayedScorecard,
        displayedLastSeq: nextDisplayedLastSeq,
        pendingScorecardsBySeq: nextPending,
        inningsSummaries: isNewMatchLoop ? [] : state.inningsSummaries,
        askHistory: isNewMatchLoop ? [] : state.askHistory,
        recapSummary: isNewMatchLoop ? null : state.recapSummary,
        predictionsByKey: isNewMatchLoop ? {} : state.predictionsByKey,
        leaderboard: isNewMatchLoop ? [] : state.leaderboard,
        chat: isNewMatchLoop ? [] : state.chat,
        unreadChatCount: isNewMatchLoop ? 0 : state.unreadChatCount,
        eventFlash,
        eventFlashKey,
      };
    });
  },

  ingestReplayBatch: (entries) => {
    if (entries.length === 0) {
      return;
    }
    set((state) => {
      const scoped = entries.filter(
        (entry) => entry.ball.matchId === state.activeMatchId,
      );
      if (scoped.length === 0) {
        return state;
      }
      const bySeq = new Map<number, BallRecord>();
      for (const existing of state.balls) {
        bySeq.set(existing.seq, existing);
      }
      let nextScorecard = state.scorecard;
      let isNewMatchLoop = false;

      for (const entry of scoped) {
        const prev = bySeq.get(entry.ball.seq);
        const rolledFromInnings2 =
          entry.ball.innings === 1 &&
          Array.from(bySeq.values()).some(
            (existingEntry) =>
              existingEntry.innings === 2 && existingEntry.seq < entry.ball.seq,
          );
        if ((prev && prev.id !== entry.ball.id) || rolledFromInnings2) {
          bySeq.clear();
          isNewMatchLoop = true;
        }
        bySeq.set(entry.ball.seq, {
          ...(prev && !isNewMatchLoop ? prev : entry.ball),
          ...entry.ball,
          commentaryPending: false,
        });
        if (entry.scorecard) {
          nextScorecard = entry.scorecard;
        }
      }

      const nextBalls = Array.from(bySeq.values())
        .sort((a, b) => a.seq - b.seq)
        .slice(-120);
      const nextLastSeq = isNewMatchLoop
        ? (nextBalls.at(-1)?.seq ?? 0)
        : Math.max(state.lastSeq, nextBalls.at(-1)?.seq ?? 0);

      saveMatchSnapshot(
        {
          scorecard: nextScorecard,
          balls: nextBalls,
          lastSeq: nextLastSeq,
        },
        state.activeMatchId,
      );

      if (isNewMatchLoop) {
        saveLastSeenChatTs(0, state.activeMatchId);
      }

      return {
        balls: nextBalls,
        scorecard: nextScorecard,
        lastSeq: nextLastSeq,
        displayedScorecard: nextScorecard,
        displayedLastSeq: nextLastSeq,
        pendingScorecardsBySeq: {},
        inningsSummaries: isNewMatchLoop ? [] : state.inningsSummaries,
        askHistory: isNewMatchLoop ? [] : state.askHistory,
        recapSummary: isNewMatchLoop ? null : state.recapSummary,
        predictionsByKey: isNewMatchLoop ? {} : state.predictionsByKey,
        leaderboard: isNewMatchLoop ? [] : state.leaderboard,
        chat: isNewMatchLoop ? [] : state.chat,
        unreadChatCount: isNewMatchLoop ? 0 : state.unreadChatCount,
      };
    });
  },

  mergeHistoryBalls: (incoming) => {
    if (incoming.length === 0) {
      return;
    }
    set((state) => {
      const scoped = incoming.filter((b) => b.matchId === state.activeMatchId);
      if (scoped.length === 0) {
        return state;
      }
      const bySeq = new Map<number, BallRecord>();
      for (const existing of state.balls) {
        bySeq.set(existing.seq, existing);
      }
      for (const ball of scoped) {
        if (!bySeq.has(ball.seq)) {
          bySeq.set(ball.seq, { ...ball, commentaryPending: false });
        }
      }
      const nextBalls = Array.from(bySeq.values())
        .sort((a, b) => a.seq - b.seq)
        .slice(-120);
      const nextLastSeq = Math.max(
        state.lastSeq,
        nextBalls.at(-1)?.seq ?? 0,
      );
      saveMatchSnapshot(
        {
          scorecard: state.scorecard,
          balls: nextBalls,
          lastSeq: nextLastSeq,
        },
        state.activeMatchId,
      );
      return {
        balls: nextBalls,
        lastSeq: nextLastSeq,
        displayedLastSeq:
          Object.keys(state.pendingScorecardsBySeq).length === 0
            ? nextLastSeq
            : state.displayedLastSeq,
      };
    });
  },

  applyCommentaryPatch: (seq, commentary) => {
    set((state) => ({
      balls: state.balls.map((ball) =>
        ball.seq === seq
          ? { ...ball, commentary, commentaryPending: false }
          : ball,
      ),
    }));
  },

  clearPendingCommentary: (seq) => {
    set((state) => ({
      balls: state.balls.map((ball) =>
        ball.seq === seq && ball.commentaryPending
          ? { ...ball, commentaryPending: false }
          : ball,
      ),
    }));
  },

  setRevealHoldActive: (active) => {
    set((state) => {
      if (state.revealHoldActive === active) {
        return state;
      }
      if (!active) {
        return {
          revealHoldActive: false,
          displayedScorecard: state.scorecard,
          displayedLastSeq: state.lastSeq,
          pendingScorecardsBySeq: {},
        };
      }
      return { revealHoldActive: true };
    });
  },

  revealBall: (seq) => {
    set((state) => {
      const targetSeq = Math.min(seq, state.lastSeq);
      if (targetSeq <= state.displayedLastSeq) {
        if (!(seq in state.pendingScorecardsBySeq)) {
          return state;
        }
        const rest = { ...state.pendingScorecardsBySeq };
        delete rest[seq];
        return { pendingScorecardsBySeq: rest };
      }

      const nextPending: Record<number, MatchScorecard | null> = {};
      for (const [key, value] of Object.entries(state.pendingScorecardsBySeq)) {
        const numericKey = Number(key);
        if (numericKey > targetSeq) {
          nextPending[numericKey] = value;
        }
      }

      const targetScorecard =
        state.pendingScorecardsBySeq[targetSeq] ?? state.scorecard;
      const revealedBall = state.balls.find((entry) => entry.seq === targetSeq);

      let eventFlash = state.eventFlash;
      let eventFlashKey = state.eventFlashKey;
      if (revealedBall?.isWicket) {
        eventFlash = "WICKET";
        eventFlashKey = state.eventFlashKey + 1;
      } else if (revealedBall && (revealedBall.runs === 4 || revealedBall.runs === 6)) {
        eventFlash = "BOUNDARY";
        eventFlashKey = state.eventFlashKey + 1;
      }

      return {
        displayedLastSeq: targetSeq,
        displayedScorecard: targetScorecard,
        pendingScorecardsBySeq: nextPending,
        eventFlash,
        eventFlashKey,
      };
    });
  },

  handleMatchReset: () => {
    set((state) => {
      saveMatchSnapshot(
        {
          scorecard: null,
          balls: [],
          lastSeq: 0,
        },
        state.activeMatchId,
      );
      saveLastSeenChatTs(0, state.activeMatchId);
      return {
        balls: [],
        scorecard: null,
        lastSeq: 0,
        displayedScorecard: null,
        displayedLastSeq: 0,
        pendingScorecardsBySeq: {},
        recapSummary: null,
        chat: [],
        unreadChatCount: 0,
        leaderboard: [],
        inningsSummaries: [],
        predictionsByKey: {},
        askHistory: [],
        eventFlash: null,
        syncToast: "NEW LIVE MATCH LOOP STARTED",
      };
    });
  },

  setConnectionStatus: (status) => {
    set((state) =>
      state.connectionStatus === status ? state : { connectionStatus: status },
    );
  },

  setWsLatencyMs: (ms) => {
    set((state) => (state.wsLatencyMs === ms ? state : { wsLatencyMs: ms }));
  },

  setServerInstanceId: (id) => {
    set((state) =>
      state.serverInstanceId === id ? state : { serverInstanceId: id },
    );
  },

  setReplaySummary: (replayedCount, fromSeq, toSeq, showToast) => {
    if (!showToast || replayedCount <= 0 || fromSeq === null || toSeq === null) {
      set({ replayedCount });
      return;
    }

    const rangeLabel =
      fromSeq === toSeq ? `SEQ #${fromSeq}` : `SEQ #${fromSeq}–#${toSeq}`;
    const toast = `SYNCED ${replayedCount} MISSED BALL${replayedCount === 1 ? "" : "S"} (${rangeLabel})`;
    set({
      replayedCount,
      syncToast: toast,
    });
  },

  dismissSyncToast: () => {
    set({ syncToast: null });
  },

  setRecapSummary: (summary) => {
    set({ recapSummary: summary });
  },

  dismissRecapSummary: () => {
    set({ recapSummary: null });
  },

  addChatMessage: (message) => {
    set((state) => {
      if (message.matchId !== state.activeMatchId) {
        return state;
      }
      if (state.chat.some((item) => item.id === message.id)) {
        return state;
      }
      const nextChat = [...state.chat, message].slice(-120);
      if (state.activeTab === "CHAT") {
        const ts = Math.max(messageTimestamp(message), Date.now());
        saveLastSeenChatTs(ts, state.activeMatchId);
        return {
          chat: nextChat,
          unreadChatCount: 0,
        };
      }
      const isFromSelf = Boolean(state.user && message.userId === state.user.id);
      return {
        chat: nextChat,
        unreadChatCount: isFromSelf
          ? state.unreadChatCount
          : state.unreadChatCount + 1,
      };
    });
  },

  setLeaderboard: (entries) => {
    set({ leaderboard: entries });
  },

  addInningsSummary: (summary) => {
    set((state) => {
      const filtered = state.inningsSummaries.filter(
        (item) => item.innings !== summary.innings,
      );
      return {
        inningsSummaries: [...filtered, summary].sort(
          (a, b) => a.innings - b.innings,
        ),
      };
    });
  },

  recordPrediction: (prediction) => {
    set((state) => {
      if (prediction.matchId !== state.activeMatchId) {
        return state;
      }
      return {
        predictionsByKey: {
          ...state.predictionsByKey,
          [predictionKey(prediction.innings, prediction.over)]: prediction,
        },
      };
    });
  },

  addAskExchange: (exchange) => {
    set((state) => ({
      askHistory: [exchange, ...state.askHistory].slice(0, 20),
    }));
  },

  setActiveTab: (tab) => {
    set((state) => {
      if (tab === "CHAT") {
        const latest = Math.max(maxMessageTimestamp(state.chat), Date.now());
        saveLastSeenChatTs(latest, state.activeMatchId);
        return {
          activeTab: tab,
          unreadChatCount: 0,
        };
      }
      return { activeTab: tab };
    });
  },

  clearEventFlash: () => {
    set({ eventFlash: null });
  },

  setAuth: (token, user) => {
    saveStoredAuth({ token, user });
    set({
      token,
      user,
      authModalOpen: false,
      authModalReason: null,
    });
  },

  clearAuth: () => {
    saveStoredAuth(null);
    set({
      token: null,
      user: null,
      predictionsByKey: {},
    });
  },

  openAuthModal: (reason) => {
    set({
      authModalOpen: true,
      authModalReason: reason ?? null,
    });
  },

  closeAuthModal: () => {
    set({
      authModalOpen: false,
      authModalReason: null,
    });
  },

  setWicketAlertsEnabled: (enabled) => {
    saveWicketAlertsPref(enabled);
    set({ wicketAlertsEnabled: enabled });
  },

  setOfflineCountdown: (seconds) => {
    set({ offlineCountdown: seconds });
  },
}));

export function hasPredictedOver(
  predictionsByKey: Readonly<Record<string, PredictionRecord>>,
  innings: number,
  over: number,
): PredictionRecord | undefined {
  return predictionsByKey[predictionKey(innings, over)];
}

export function getLatestLastSeq(): number {
  return useMatchStore.getState().lastSeq;
}
