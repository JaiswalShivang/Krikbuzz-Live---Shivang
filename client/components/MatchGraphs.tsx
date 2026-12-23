"use client";

import { useMemo, useState } from "react";
import { pluralize } from "@/lib/formatHelpers";
import { deriveOverSummaries } from "@/lib/scorecardStats";
import type { BallRecord } from "@/types/krikbuzz";

interface MatchGraphsProps {
  readonly balls: readonly BallRecord[];
  readonly totalOvers: number;
  readonly currentInnings: number;
  readonly battingTeam: string;
}

interface ProgressionPoint {
  readonly xIdx: number;
  readonly runs: number;
}

function buildProgression(
  balls: readonly BallRecord[],
  innings: number,
  maxOvers: number,
): {
  readonly points: readonly ProgressionPoint[];
  readonly wicketDots: readonly ProgressionPoint[];
} {
  const innBalls = balls.filter((b) => b.innings === innings);
  if (innBalls.length === 0) {
    return { points: [], wicketDots: [] };
  }

  const perOver = new Array<number>(maxOvers).fill(0);
  const wicketsByOver = new Array<number>(maxOvers).fill(0);
  let maxOverSeen = 0;

  for (const ball of innBalls) {
    const idx = Math.max(0, Math.min(maxOvers - 1, ball.over));
    perOver[idx] = (perOver[idx] ?? 0) + ball.runs + ball.extras;
    if (ball.isWicket) {
      wicketsByOver[idx] = (wicketsByOver[idx] ?? 0) + 1;
    }
    if (idx > maxOverSeen) {
      maxOverSeen = idx;
    }
  }

  const points: ProgressionPoint[] = [{ xIdx: 0, runs: 0 }];
  const wicketDots: ProgressionPoint[] = [];
  let running = 0;

  for (let i = 0; i <= maxOverSeen; i += 1) {
    running += perOver[i] ?? 0;
    const pt = { xIdx: i + 1, runs: running };
    points.push(pt);
    if ((wicketsByOver[i] ?? 0) > 0) {
      wicketDots.push(pt);
    }
  }

  return { points, wicketDots };
}

export function MatchGraphs({
  balls,
  totalOvers,
  currentInnings,
  battingTeam,
}: MatchGraphsProps) {
  const [selectedOver, setSelectedOver] = useState<number | null>(null);

  const overSummaries = useMemo(
    () => deriveOverSummaries(balls, currentInnings, totalOvers),
    [balls, currentInnings, totalOvers],
  );

  const { inn1, inn2, maxCumRuns, maxOverRuns } = useMemo(() => {
    const s1 = buildProgression(balls, 1, totalOvers);
    const s2 = buildProgression(balls, 2, totalOvers);
    const allCum = [
      ...s1.points.map((p) => p.runs),
      ...s2.points.map((p) => p.runs),
    ];
    const peakOver = overSummaries.reduce(
      (max, entry) => Math.max(max, entry.runs),
      0,
    );
    return {
      inn1: s1,
      inn2: s2,
      maxCumRuns: Math.max(20, ...allCum),
      maxOverRuns: Math.max(12, peakOver),
    };
  }, [balls, totalOvers, overSummaries]);

  if (balls.length === 0) {
    return (
      <div className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/60 px-4 py-8 text-center text-xs text-zinc-400">
        Graphs populate after the first completed delivery
      </div>
    );
  }

  const isInd = battingTeam.toUpperCase() === "IND";
  const activeColor = isInd ? "#3B82F6" : "#F5B800";

  const lineW = 420;
  const lineH = 136;
  const padL = 30;
  const padR = 14;
  const padT = 16;
  const padB = 22;
  const plotW = lineW - padL - padR;
  const plotH = lineH - padT - padB;
  const toX = (xIdx: number) => padL + (xIdx / Math.max(1, totalOvers)) * plotW;
  const toY = (runs: number) => padT + plotH - (runs / maxCumRuns) * plotH;
  const toPts = (pts: readonly ProgressionPoint[]) =>
    pts.map((p) => `${toX(p.xIdx).toFixed(1)},${toY(p.runs).toFixed(1)}`).join(" ");

  const activeSeries =
    currentInnings === 2 && inn2.points.length > 0 ? inn2 : inn1;
  const activeLast = activeSeries.points.at(-1) ?? null;

  const activeBarSummary =
    selectedOver !== null
      ? overSummaries.find((entry) => entry.over === selectedOver) ?? null
      : null;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/65 px-3 py-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-mono font-semibold tracking-wider uppercase text-zinc-200">
            Score Progression
          </span>
          <div className="flex items-center gap-2.5 text-[10px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block h-[2px] w-3"
                style={{ backgroundColor: activeColor }}
              />
              <span>{battingTeam}</span>
            </span>
            {currentInnings === 2 && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-[2px] w-3 border-t border-dashed border-slate-400" />
                <span>Inn 1</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[#E11D48]" />
              <span>Wkt</span>
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${lineW} ${lineH}`}
          className="h-36 w-full select-none"
          role="img"
          aria-label="Score progression chart"
        >
          {[0, 0.5, 1].map((ratio) => {
            const y = padT + plotH - ratio * plotH;
            const val = Math.round(maxCumRuns * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={lineW - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fill="#A1A1AA"
                  fontSize="9"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {Array.from({ length: totalOvers }, (_, idx) => {
            const x = toX(idx + 1);
            return (
              <text
                key={idx}
                x={x}
                y={lineH - 5}
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="9.5"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                Ov {idx + 1}
              </text>
            );
          })}

          {inn1.points.length > 1 && (
            <polyline
              fill="none"
              stroke={currentInnings === 2 ? "#94A3B8" : activeColor}
              strokeWidth={currentInnings === 2 ? "1.75" : "2.5"}
              strokeDasharray={currentInnings === 2 ? "4 3" : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPts(inn1.points)}
            />
          )}

          {inn2.points.length > 1 && (
            <polyline
              fill="none"
              stroke={activeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPts(inn2.points)}
            />
          )}

          {activeSeries.wicketDots.map((pt, idx) => (
            <circle
              key={`w-${pt.xIdx}-${idx}`}
              cx={toX(pt.xIdx)}
              cy={toY(pt.runs)}
              r="3.8"
              fill="#E11D48"
              stroke="#060709"
              strokeWidth="1.2"
            />
          ))}

          {activeLast && (
            <circle
              cx={toX(activeLast.xIdx)}
              cy={toY(activeLast.runs)}
              r="3.6"
              fill={activeColor}
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
          )}
        </svg>
      </div>

      <div className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/65 px-3 py-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-mono font-semibold tracking-wider uppercase text-zinc-200">
            Runs Per Over
          </span>
          {activeBarSummary ? (
            <span className="font-mono text-[10.5px] text-zinc-200">
              Ov {activeBarSummary.over + 1}:{" "}
              <span className="text-[#F5B800]">
                {pluralize(activeBarSummary.runs, "run")}
              </span>{" "}
              ·{" "}
              <span className="text-[#FB7185]">
                {pluralize(activeBarSummary.wickets, "wicket")}
              </span>
            </span>
          ) : (
            <span className="text-[10px] text-zinc-400">
              Red cap marks wicket overs
            </span>
          )}
        </div>

        <svg
          viewBox="0 0 420 136"
          className="h-36 w-full select-none"
          role="img"
          aria-label="Runs per over bar chart"
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = 112 - ratio * 84;
            return (
              <line
                key={ratio}
                x1="20"
                y1={y}
                x2="404"
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
            );
          })}

          {Array.from({ length: totalOvers }, (_, overIdx) => {
            const summary = overSummaries.find(
              (entry) => entry.over === overIdx,
            );
            const runs = summary?.runs ?? 0;
            const wickets = summary?.wickets ?? 0;
            const hasWicket = wickets > 0;
            const slotWidth = 384 / Math.max(totalOvers, 1);
            const barWidth = Math.min(46, slotWidth * 0.58);
            const x = 20 + overIdx * slotWidth + (slotWidth - barWidth) / 2;
            const barHeight =
              runs > 0 ? Math.max(6, (runs / maxOverRuns) * 80) : 2;
            const y = 112 - barHeight;
            const fill = !summary
              ? "rgba(255,255,255,0.06)"
              : hasWicket
                ? "rgba(225,29,72,0.72)"
                : activeColor;

            return (
              <g
                key={overIdx}
                className="cursor-pointer"
                onMouseEnter={() =>
                  summary ? setSelectedOver(overIdx) : setSelectedOver(null)
                }
                onMouseLeave={() => setSelectedOver(null)}
                onClick={() =>
                  summary
                    ? setSelectedOver((prev) =>
                        prev === overIdx ? null : overIdx,
                      )
                    : undefined
                }
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx="4"
                  fill={fill}
                  opacity={summary ? 0.88 : 0.4}
                />

                {hasWicket && (
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={3.5}
                    rx="2"
                    fill="#FF3B4E"
                  />
                )}

                {summary && (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(12, y - 5)}
                    textAnchor="middle"
                    fill="#F3F6FA"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {runs}
                  </text>
                )}

                <text
                  x={x + barWidth / 2}
                  y="129"
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontSize="9.5"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  Ov {overIdx + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
