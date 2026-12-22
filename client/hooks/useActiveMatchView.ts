"use client";

import { useMemo } from "react";
import {
  buildDemoFormatSummary,
  getMatchFormatMeta,
  getStaticFixture,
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
  const selectedMatchId = useMatchStore((state) => state.selectedMatchId);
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
    if (selectedMatchId === "demo-5ov") {
      const summary = buildDemoFormatSummary(scorecard);
      return {
        isLiveDemo: true,
        meta: getMatchFormatMeta("demo-5ov"),
        teamA,
        teamB,
        totalOvers,
        scorecard,
        balls: visibleBalls,
        inningsSummaries,
        lastSeq,
        ...summary,
      };
    }

    const fixture = getStaticFixture(selectedMatchId);
    return {
      isLiveDemo: false,
      meta: fixture.meta,
      teamA: fixture.meta.teamA,
      teamB: fixture.meta.teamB,
      totalOvers: fixture.meta.totalOvers,
      scorecard: fixture.scorecard,
      balls: fixture.balls,
      inningsSummaries: fixture.inningsSummaries,
      lastSeq: fixture.scorecard.lastSeq,
      primaryStatusLabel: fixture.primaryStatusLabel,
      secondaryMetricLabel: fixture.secondaryMetricLabel,
      progressCurrent: fixture.progressCurrent,
      progressTotal: fixture.progressTotal,
      progressTone: fixture.progressTone,
      extraBadge: fixture.extraBadge,
    };
  }, [
    selectedMatchId,
    teamA,
    teamB,
    totalOvers,
    scorecard,
    visibleBalls,
    inningsSummaries,
    lastSeq,
  ]);
}
