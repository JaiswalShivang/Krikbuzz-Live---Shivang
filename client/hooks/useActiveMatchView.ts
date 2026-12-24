"use client";

import { useMemo } from "react";
import {
  buildDemoFormatSummary,
  getMatchFormatMeta,
  type FixtureSnapshot,
  type MatchFormatMeta,
} from "@/lib/matchFormats";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord, InningsSummary, MatchScorecard } from "@/types/krikbuzz";

export interface ActiveMatchView {
  readonly isLiveDemo: boolean;
  readonly meta: MatchFormatMeta;
  readonly teamA: string;
  readonly teamB: string;
  readonly totalOvers: number;
  readonly scorecard: MatchScorecard | null;
  readonly balls: readonly BallRecord[];
  readonly inningsSummaries: readonly InningsSummary[];
  readonly lastSeq: number;
  readonly primaryStatusLabel: string;
  readonly secondaryMetricLabel: string;
  readonly progressCurrent: number;
  readonly progressTotal: number;
  readonly progressTone: FixtureSnapshot["progressTone"];
  readonly extraBadge: string | null;
}

export function useActiveMatchView(): ActiveMatchView {
  const matchTitle = useMatchStore((state) => state.matchTitle);
  const teamA = useMatchStore((state) => state.teamA);
  const teamB = useMatchStore((state) => state.teamB);
  const totalOvers = useMatchStore((state) => state.totalOvers);
  const scorecard = useMatchStore((state) => state.displayedScorecard);
  const balls = useMatchStore((state) => state.balls);
  const inningsSummaries = useMatchStore((state) => state.inningsSummaries);
  const lastSeq = useMatchStore((state) => state.displayedLastSeq);

  const visibleBalls = useMemo(() => {
    const tail = balls.at(-1);
    if (!tail || tail.seq <= lastSeq) {
      return balls;
    }
    return balls.filter((b) => b.seq <= lastSeq);
  }, [balls, lastSeq]);

  return useMemo(() => {
    const baseMeta = getMatchFormatMeta("demo-5ov");
    const isCompleted = scorecard?.status === "COMPLETED";
    const meta: MatchFormatMeta = {
      ...baseMeta,
      shortLabel: `${teamA} vs ${teamB}`,
      title: `${teamA} vs ${teamB} (${matchTitle})`,
      subtitle: isCompleted ? "COMPLETED · Result" : "LIVE · 5-Over Loop",
      badgeText: isCompleted ? "RESULT" : "5-OVER LIVE",
      badgeTone: isCompleted ? "azure" : "amber",
      isLiveDemo: !isCompleted,
      teamA,
      teamB,
      totalOvers,
    };

    const summary = buildDemoFormatSummary(scorecard);
    return {
      isLiveDemo: !isCompleted,
      meta,
      teamA,
      teamB,
      totalOvers,
      scorecard,
      balls: visibleBalls,
      inningsSummaries,
      lastSeq,
      ...summary,
    };
  }, [
    matchTitle,
    teamA,
    teamB,
    totalOvers,
    scorecard,
    visibleBalls,
    inningsSummaries,
    lastSeq,
  ]);
}
