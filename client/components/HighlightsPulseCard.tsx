"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { pluralize } from "@/lib/formatHelpers";
import { deriveOverSummaries } from "@/lib/scorecardStats";

export function HighlightsPulseCard() {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const view = useActiveMatchView();
  const { inningsSummaries, balls, scorecard, totalOvers } = view;

  const activeInnings = scorecard?.currentInnings ?? 1;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;

  const latestSummary = useMemo(() => {
    if (inningsSummaries.length === 0) {
      return null;
    }
    return [...inningsSummaries].sort((a, b) => b.innings - a.innings)[0]!;
  }, [inningsSummaries]);

  const latestSummaryBallCount = useMemo(() => {
    if (!latestSummary) {
      return 0;
    }
    return balls.filter((b) => b.innings === latestSummary.innings).length;
  }, [balls, latestSummary]);

  const pulseMetrics = useMemo(() => {
    const innBalls = balls.filter((b) => b.innings === activeInnings);
    const legalBalls = innBalls.filter((b) => b.isLegal).length;
    const currentOver = Math.min(maxOvers - 1, Math.floor(legalBalls / 6));
    const fours = innBalls.filter((b) => b.runs === 4).length;
    const sixes = innBalls.filter((b) => b.runs === 6).length;
    const dots = innBalls.filter(
      (b) => b.isLegal && b.runs === 0 && b.extras === 0 && !b.isWicket,
    ).length;
    const overs = deriveOverSummaries(balls, activeInnings, maxOvers);
    const thisOver = overs.find((o) => o.over === currentOver) ?? null;
    return { fours, sixes, dots, thisOver };
  }, [balls, activeInnings, maxOvers]);

  return (
    <div className="shrink-0 border-b border-white/[0.08] bg-[#0A0D12]">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2 text-xs sm:flex sm:items-center sm:justify-between sm:gap-4 sm:px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400">
            Boundaries
          </span>
          <span className="font-mono text-[11.5px] font-bold tabular-nums text-[#F5B800]">
            {pulseMetrics.fours}×4 · {pulseMetrics.sixes}×6
          </span>
        </div>

        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400">
            Dot Balls
          </span>
          <span className="font-mono text-[11.5px] font-bold tabular-nums text-[#F3F6FA]">
            {pulseMetrics.dots}
          </span>
        </div>

        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400">
            Run Rate
          </span>
          <span className="font-mono text-[11.5px] font-bold tabular-nums text-[#00E599]">
            {(scorecard?.runRate ?? 0).toFixed(2)}
          </span>
        </div>

        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400">
            This Over
          </span>
          <span className="truncate font-mono text-[11.5px] font-bold tabular-nums text-zinc-200">
            {pulseMetrics.thisOver
              ? `${pulseMetrics.thisOver.runs} runs · ${pulseMetrics.thisOver.wickets} wkt`
              : "—"}
          </span>
        </div>
      </div>

      {latestSummary && (
        <div className="border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setSummaryOpen((prev) => !prev)}
            aria-expanded={summaryOpen}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] font-semibold text-[#F5B800] transition hover:bg-white/[0.03] cursor-pointer sm:px-4"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>
                Innings {latestSummary.innings} AI Summary (3 Highlights)
              </span>
              <span className="rounded border border-[#F5B800]/30 bg-[#F5B800]/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider text-amber-200">
                Based on {pluralize(latestSummaryBallCount, "verified delivery", "verified deliveries")}
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold tracking-wider uppercase text-[#F5B800]">
              <span>{summaryOpen ? "Hide" : "View"}</span>
              {summaryOpen ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              )}
            </span>
          </button>

          {summaryOpen && (
            <ul className="space-y-1 border-t border-white/[0.05] px-3 py-2 text-xs text-zinc-200 sm:px-4">
              {latestSummary.highlights.slice(0, 3).map((bullet, idx) => (
                <li key={idx} className="flex items-baseline gap-2">
                  <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-[#F5B800]">
                    0{idx + 1}
                  </span>
                  <span className="min-w-0 leading-snug">{bullet}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
