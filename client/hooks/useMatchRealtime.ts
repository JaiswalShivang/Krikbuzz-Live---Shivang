"use client";

import { useEffect, useRef } from "react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { WS_URL } from "@/lib/config";
import {
  installUserInteractionTracker,
  summarizeMissedBalls,
} from "@/lib/formatHelpers";
import {
  isWebPushActive,
  markWicketSeqNotified,
  shouldNotifyWicketSeq,
} from "@/lib/pushClient";
import { MatchWebSocketClient } from "@/lib/wsClient";
import { useMatchStore } from "@/store/useMatchStore";
import type {
  BallRecord,
  ChatMessage,
  LeaderboardEntry,
  MatchScorecard,
} from "@/types/krikbuzz";

export interface MatchRealtimeListeners {
  readonly onLiveBall?: (ball: BallRecord) => void;
  readonly onCommentaryPatch?: (seq: number, commentary: string) => void;
  readonly onMatchReset?: () => void;
}

function triggerWicketNotification(
  ball: BallRecord,
  scorecard: MatchScorecard | null,
): void {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return;
  }
  if (Notification.permission !== "granted") {
    return;
  }
  if (isWebPushActive() && document.hidden) {
    return;
  }
  if (!shouldNotifyWicketSeq(ball.matchId, ball.seq)) {
    return;
  }
  markWicketSeqNotified(ball.matchId, ball.seq);

  const score = scorecard
    ? `${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets}`
    : "";
  const title = "WICKET — Krikbuzz Live";
  const body = `${ball.over}.${ball.ballInOver} ${ball.batter} (${ball.wicketType ?? "OUT"}) b ${ball.bowler}${score ? ` · ${score}` : ""}`;
  const tag = `wicket-${ball.matchId}-${ball.seq}`;

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && "showNotification" in reg) {
          return reg.showNotification(title, {
            body,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag,
            data: { url: "/", matchId: ball.matchId, seq: ball.seq },
          });
        }
        new Notification(title, { body, tag });
        return undefined;
      })
      .catch(() => {
        try {
          new Notification(title, { body, tag });
        } catch {
          return;
        }
      });
    return;
  }

  try {
    new Notification(title, { body, tag });
  } catch {
    return;
  }
}

export function useMatchRealtime(
  listeners?: MatchRealtimeListeners,
): { simulateOffline: () => void } {
  const clientRef = useRef<MatchWebSocketClient | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commentaryTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const revealTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const hiddenSinceSeqRef = useRef<number | null>(null);
  const recapIdRef = useRef<number>(0);
  const listenersRef = useRef<MatchRealtimeListeners | undefined>(listeners);

  useEffect(() => {
    listenersRef.current = listeners;
  }, [listeners]);

  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const authToken = useMatchStore((state) => state.token);
  const activeTab = useMatchStore((state) => state.activeTab);
  const eventFlashKey = useMatchStore((state) => state.eventFlashKey);
  const syncToast = useMatchStore((state) => state.syncToast);

  useEffect(() => {
    useMatchStore.getState().hydrateFromStorage();
    return installUserInteractionTracker();
  }, []);

  useEffect(() => {
    if (!eventFlashKey) {
      return;
    }
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = setTimeout(() => {
      useMatchStore.getState().clearEventFlash();
    }, 700);
    return () => {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
    };
  }, [eventFlashKey]);

  useEffect(() => {
    if (!syncToast) {
      return;
    }
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      useMatchStore.getState().dismissSyncToast();
    }, 4500);
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [syncToast]);

  useEffect(() => {
    const refreshMatches = () => {
      void apiClient
        .getMatches()
        .then((res) => {
          const current = useMatchStore.getState();
          current.setMatches(res.matches);
          const matched = res.matches.find((m) => m.id === current.activeMatchId);
          if (matched) {
            current.setMatchMeta(matched);
          }
        })
        .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          useMatchStore.getState().clearAuth();
        }
      });
    };

    refreshMatches();
    const intervalMs = activeTab === "HOME" ? 5000 : 10000;
    const timer = setInterval(refreshMatches, intervalMs);
    return () => clearInterval(timer);
  }, [activeTab]);

  useEffect(() => {
    if (!authToken) {
      return;
    }
    const targetMatchId = activeMatchId;
    void apiClient
      .getMyPredictions(targetMatchId, authToken)
      .then((res) => {
        if (useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        useMatchStore.getState().setPredictions(res.predictions);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          useMatchStore.getState().clearAuth();
        }
      });
  }, [activeMatchId, authToken]);

  useEffect(() => {
    const targetMatchId = activeMatchId;
    let cancelled = false;
    listenersRef.current?.onMatchReset?.();

    const handleVisibility = () => {
      const current = useMatchStore.getState();
      if (current.activeMatchId !== targetMatchId) {
        return;
      }
      if (document.hidden) {
        hiddenSinceSeqRef.current = current.lastSeq;
        return;
      }
      const since = hiddenSinceSeqRef.current;
      hiddenSinceSeqRef.current = null;
      if (since === null) {
        return;
      }
      const missed = current.balls.filter((ball) => ball.seq > since);
      if (missed.length >= 2) {
        recapIdRef.current += 1;
        const summary = summarizeMissedBalls(
          missed,
          current.scorecard,
          recapIdRef.current,
        );
        if (summary) {
          current.setRecapSummary(summary);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    void Promise.allSettled([
      apiClient.getMatches(),
      apiClient.getLeaderboard(targetMatchId),
      apiClient.getChatMessages(targetMatchId),
      apiClient.getInningsSummaries(targetMatchId),
      apiClient.getBallsSince(targetMatchId, 0),
    ]).then(([matchesRes, lbRes, chatRes, sumRes, ballsRes]) => {
      if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
        return;
      }
      const current = useMatchStore.getState();
      if (matchesRes.status === "fulfilled") {
        current.setMatches(matchesRes.value.matches);
        const matchObj = matchesRes.value.matches.find(
          (m) => m.id === targetMatchId,
        );
        if (matchObj) {
          current.setMatchMeta(matchObj);
        }
      }
      if (lbRes.status === "fulfilled") {
        current.setLeaderboard(lbRes.value.leaderboard);
      }
      if (chatRes.status === "fulfilled") {
        current.setChatMessages(chatRes.value.messages);
      }
      if (sumRes.status === "fulfilled") {
        current.setInningsSummaries(
          sumRes.value.summaries.map((item) => ({
            innings: item.innings,
            highlights: item.highlights,
            receivedAt: item.createdAt,
          })),
        );
      }
      if (ballsRes.status === "fulfilled" && ballsRes.value.balls.length > 0) {
        current.mergeHistoryBalls(ballsRes.value.balls);
      }
    });

    const commentaryTimers = commentaryTimersRef.current;
    const revealTimers = revealTimersRef.current;

    const client = new MatchWebSocketClient(WS_URL, targetMatchId, {
      getSinceSeq: () =>
        useMatchStore.getState().activeMatchId === targetMatchId
          ? useMatchStore.getState().lastSeq
          : 0,
      onStatusChange: (status) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        useMatchStore.getState().setConnectionStatus(status);
      },
      onLatency: (ms) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        useMatchStore.getState().setWsLatencyMs(ms);
      },
      onOfflineCountdown: (seconds) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        useMatchStore.getState().setOfflineCountdown(seconds);
      },
      onReplayBatch: (events) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        const entries: { ball: BallRecord; scorecard: MatchScorecard | null }[] = [];
        let lastInstanceId: string | null = null;
        for (const envelope of events) {
          if (envelope.matchId && envelope.matchId !== targetMatchId) {
            continue;
          }
          if (envelope.instanceId) {
            lastInstanceId = envelope.instanceId;
          }
          const payload = envelope.payload as
            | { ball?: BallRecord; scorecard?: MatchScorecard | null }
            | undefined;
          if (payload?.ball && payload.ball.matchId === targetMatchId) {
            entries.push({
              ball: payload.ball,
              scorecard: payload.scorecard ?? null,
            });
          }
        }
        const current = useMatchStore.getState();
        if (lastInstanceId) {
          current.setServerInstanceId(lastInstanceId);
        }
        current.ingestReplayBatch(entries);
      },
      onReplayComplete: ({
        replayedCount,
        fromSeq,
        toSeq,
        isReconnect,
        replayedEvents,
      }) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        const current = useMatchStore.getState();
        if (isReconnect && replayedCount >= 2) {
          const missedBalls: BallRecord[] = [];
          for (const env of replayedEvents) {
            const payload = env.payload as { ball?: BallRecord } | undefined;
            if (payload?.ball && payload.ball.matchId === targetMatchId) {
              missedBalls.push(payload.ball);
            }
          }
          const sourceBalls =
            missedBalls.length >= 2
              ? missedBalls
              : fromSeq !== null
                ? current.balls.filter((ball) => ball.seq >= fromSeq)
                : [];
          recapIdRef.current += 1;
          const summary = summarizeMissedBalls(
            sourceBalls,
            current.scorecard,
            recapIdRef.current,
          );
          if (summary) {
            current.setRecapSummary(summary);
            current.setReplaySummary(replayedCount, fromSeq, toSeq, false);
            return;
          }
        }
        current.setReplaySummary(replayedCount, fromSeq, toSeq, isReconnect);
      },
      onEvent: (envelope, { isReplaying }) => {
        if (cancelled || useMatchStore.getState().activeMatchId !== targetMatchId) {
          return;
        }
        if (envelope.matchId && envelope.matchId !== targetMatchId) {
          return;
        }
        const current = useMatchStore.getState();
        if (envelope.instanceId) {
          current.setServerInstanceId(envelope.instanceId);
        }

        if (envelope.type === "match_reset") {
          for (const timer of revealTimers.values()) {
            clearTimeout(timer);
          }
          revealTimers.clear();
          current.handleMatchReset();
          listenersRef.current?.onMatchReset?.();
          return;
        }

        if (envelope.type === "ball") {
          const payload = envelope.payload as
            | { ball?: BallRecord; scorecard?: MatchScorecard | null }
            | undefined;
          if (!payload?.ball || payload.ball.matchId !== targetMatchId) {
            return;
          }
          current.ingestBall(payload.ball, payload.scorecard ?? null, {
            isLive: true,
            replaying: isReplaying,
          });

          if (!isReplaying) {
            listenersRef.current?.onLiveBall?.(payload.ball);

            const seq = payload.ball.seq;
            const prevRevealTimer = revealTimers.get(seq);
            if (prevRevealTimer) {
              clearTimeout(prevRevealTimer);
            }
            const revealTimer = setTimeout(() => {
              if (useMatchStore.getState().activeMatchId === targetMatchId) {
                useMatchStore.getState().revealBall(seq);
              }
              revealTimers.delete(seq);
            }, 850);
            revealTimers.set(seq, revealTimer);

            const existingTimer = commentaryTimers.get(seq);
            if (existingTimer) {
              clearTimeout(existingTimer);
            }
            const timer = setTimeout(() => {
              if (useMatchStore.getState().activeMatchId === targetMatchId) {
                useMatchStore.getState().clearPendingCommentary(seq);
              }
              commentaryTimers.delete(seq);
            }, 4000);
            commentaryTimers.set(seq, timer);

            if (payload.ball.isWicket && current.wicketAlertsEnabled) {
              triggerWicketNotification(payload.ball, payload.scorecard ?? null);
            }
          }
          return;
        }

        if (envelope.type === "commentary") {
          const payload = envelope.payload as
            | { seq?: number; commentary?: string }
            | undefined;
          if (
            typeof payload?.seq === "number" &&
            typeof payload.commentary === "string"
          ) {
            const timer = commentaryTimers.get(payload.seq);
            if (timer) {
              clearTimeout(timer);
              commentaryTimers.delete(payload.seq);
            }
            current.applyCommentaryPatch(payload.seq, payload.commentary);
            listenersRef.current?.onCommentaryPatch?.(
              payload.seq,
              payload.commentary,
            );
          }
          return;
        }

        if (envelope.type === "chat") {
          const payload = envelope.payload as { message?: ChatMessage } | undefined;
          if (payload?.message && payload.message.matchId === targetMatchId) {
            current.addChatMessage(payload.message);
          }
          return;
        }

        if (envelope.type === "leaderboard") {
          const payload = envelope.payload as
            | { leaderboard?: LeaderboardEntry[] }
            | undefined;
          if (Array.isArray(payload?.leaderboard)) {
            current.setLeaderboard(payload.leaderboard);
            if (current.token) {
              void apiClient
                .getMyPredictions(targetMatchId, current.token)
                .then((res) => {
                  if (useMatchStore.getState().activeMatchId === targetMatchId) {
                    useMatchStore.getState().setPredictions(res.predictions);
                  }
                })
                .catch(() => {});
            }
          }
          return;
        }

        if (envelope.type === "innings_summary") {
          const payload = envelope.payload as
            | { innings?: number; highlights?: string[] }
            | undefined;
          if (
            typeof payload?.innings === "number" &&
            Array.isArray(payload.highlights)
          ) {
            const activeInnings = current.scorecard?.currentInnings ?? 1;
            if (payload.innings > activeInnings) {
              return;
            }
            current.addInningsSummary({
              innings: payload.innings,
              highlights: payload.highlights,
              receivedAt: envelope.timestamp ?? new Date().toISOString(),
            });
          }
        }
      },
    });

    clientRef.current = client;
    client.start();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      client.stop();
      clientRef.current = null;
      for (const timer of commentaryTimers.values()) {
        clearTimeout(timer);
      }
      commentaryTimers.clear();
      for (const timer of revealTimers.values()) {
        clearTimeout(timer);
      }
      revealTimers.clear();
    };
  }, [activeMatchId]);

  return {
    simulateOffline: () => {
      clientRef.current?.simulateOffline(5000);
    },
  };
}
