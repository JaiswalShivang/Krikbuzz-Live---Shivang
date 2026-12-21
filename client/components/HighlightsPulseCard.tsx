"use client";

import { useMemo } from "react";
import { Activity, Sparkles } from "lucide-react";
import { deriveOverSummaries } from "@/lib/scorecardStats";
import { useMatchStore } from "@/store/useMatchStore";

export function HighlightsPulseCard() {
  const inningsSummaries = useMatchStore((state) => state.inningsSummaries);
  const balls = useMatchStore((state) => state.balls);
  const scorecard = useMatchStore((state) => state.scorecard);
  const totalOvers = useMatchStore((state) => state.totalOvers);

  const activeInnings = scorecard?.currentInnings ?? 1;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;

  const latestSummary = useMemo(() => {
    if (inningsSummaries.length === 0) {
      return null;
    }
    return [...inningsSummaries].sort((a, b) => b.innings - a.innings)[0]!;
  }, [inningsSummaries]);

  const pulseMetrics = useMemo(() => {
    const innBalls = balls.filter((b) => b.innings === activeInnings);
    const boundaries = innBalls.filter((b) => b.runs === 4 || b.runs === 6).length;
    const fours = innBalls.filter((b) => b.runs === 4).length;
    const sixes = innBalls.filter((b) => b.runs === 6).length;
    const dots = innBalls.filter(
      (b) => b.isLegal && b.runs === 0 && b.extras === 0 && !b.isWicket,
    ).length;
    const recentOvers = deriveOverSummaries(
      balls,
      activeInnings,
      maxOvers,
    ).slice(-2);
    return { boundaries, fours, sixes, dots, recentOvers };
  }, [balls, activeInnings, maxOvers]);

  if (latestSummary) {
    return (
      <article className="flex h-full flex-col rounded-2xl border border-amber-500/20 bg-[#111722] p-3.5 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]">
        <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.06] pb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-xs font-semibold tracking-wide text-[#F3F6FA]">
              Innings {latestSummary.innings} Highlights
            </h2>
          </div>
          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-400">
            AI Summary
          </span>
        </div>
        <ul className="slim-scroll flex-1 space-y-2 overflow-y-auto text-[12.5px] leading-snug text-slate-200">
          {latestSummary.highlights.slice(0, 3).map((bullet, idx) => (
            <li key={idx} className="flex gap-2.5">
              <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#FBBF24]">
                0{idx + 1}
              </span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </article>
    );
  }

  return (
    <article className="flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#111722] p-3.5 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]">
      <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.06] pb-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#00E599]/12 text-[#00E599]">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-xs font-semibold tracking-wide text-[#F3F6FA]">
            Match Pulse
          </h2>
        </div>
        <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-400">
          Live Stats
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Boundaries
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold leading-none tabular-nums text-[#FBBF24]">
            {pulseMetrics.boundaries}
          </div>
          <div className="mt-1 font-mono text-[10px] tabular-nums text-slate-400">
            {pulseMetrics.fours}×4 · {pulseMetrics.sixes}×6
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Dot Balls
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold leading-none tabular-nums text-[#F3F6FA]">
            {pulseMetrics.dots}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Pressure</div>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Run Rate
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold leading-none tabular-nums text-[#00E599]">
            {(scorecard?.runRate ?? 0).toFixed(1)}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">
            Inns {activeInnings}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Last 2 Overs
        </div>
        {pulseMetrics.recentOvers.length === 0 ? (
          <p className="text-xs text-slate-400">
            Summary unlocks as soon as the first over is underway.
          </p>
        ) : (
          pulseMetrics.recentOvers.map((over) => (
            <div
              key={`${over.innings}-${over.over}`}
              className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-white/[0.025] px-2.5 py-1.5 text-xs"
            >
              <span className="font-medium text-slate-300">
                Over{" "}
                <span className="font-mono tabular-nums">{over.over + 1}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-200">
                {over.runs} runs · {over.wickets} wkt
              </span>
            </div>
          ))
        )}
      </div>
    </article>
  );
}
