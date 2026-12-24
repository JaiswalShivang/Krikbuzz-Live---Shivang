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

function buildRoundedTopBarPath(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): string {
  const radius = Math.min(r, w / 2, h);
  if (h <= radius) {
    return `M${x},${y + h} L${x},${y} L${x + w},${y} L${x + w},${y + h} Z`;
  }
  return `M${x},${y + h} L${x},${y + radius} Q${x},${y} ${x + radius},${y} L${x + w - radius},${y} Q${x + w},${y} ${x + w},${y + radius} L${x + w},${y + h} Z`;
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
      <div className="rounded-xl border border-white/[0.08] bg-[#07080B]/80 px-4 py-8 text-center text-xs text-[#9CA3AF]">
        Graphs populate after the first completed delivery
      </div>
    );
  }

  const amberColor = "#F5B700";
  const cyanColor = "#22D3EE";
  const crimsonColor = "#D91636";

  const lineW = 420;
  const lineH = 140;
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
      <div className="rounded-xl border border-white/[0.08] bg-[#07080B]/85 px-3.5 py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-mono font-semibold tracking-wider uppercase text-[#F4F5F7]">
            Score Progression
          </span>
          <div className="flex items-center gap-3 text-[10px] text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[2.5px] w-3.5 rounded-full"
                style={{ backgroundColor: amberColor }}
              />
              <span className="font-semibold text-[#F4F5F7]">{battingTeam}</span>
            </span>
            {currentInnings === 2 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-3.5 border-t border-dashed border-[#9CA3AF]" />
                <span>Inn 1</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#D91636] shadow-[0_0_8px_rgba(217,22,54,0.8)]" />
              <span>Wicket over</span>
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
                  fill="#9AA7B8"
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
                fill="#9AA7B8"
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
              stroke={currentInnings === 2 ? "#9CA3AF" : amberColor}
              strokeWidth={currentInnings === 2 ? "1.75" : "2.6"}
              strokeDasharray={currentInnings === 2 ? "4 3" : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPts(inn1.points)}
            />
          )}

          {inn2.points.length > 1 && (
            <polyline
              fill="none"
              stroke={amberColor}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPts(inn2.points)}
            />
          )}

          {activeSeries.wicketDots.map((pt, idx) => (
            <g key={`w-${pt.xIdx}-${idx}`}>
              <circle
                cx={toX(pt.xIdx)}
                cy={toY(pt.runs)}
                r="6.5"
                fill="rgba(217,22,54,0.28)"
              />
              <circle
                cx={toX(pt.xIdx)}
                cy={toY(pt.runs)}
                r="3.8"
                fill={crimsonColor}
                stroke="#07080B"
                strokeWidth="1.2"
              />
            </g>
          ))}

          {activeLast && (
            <circle
              cx={toX(activeLast.xIdx)}
              cy={toY(activeLast.runs)}
              r="3.8"
              fill={amberColor}
              stroke="#07080B"
              strokeWidth="1.2"
            />
          )}
        </svg>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#07080B]/85 px-3.5 py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-mono font-semibold tracking-wider uppercase text-[#F4F5F7]">
            Runs Per Over
          </span>
          {activeBarSummary ? (
            <span className="font-mono text-[10.5px] text-[#F4F5F7]">
              Ov {activeBarSummary.over + 1}:{" "}
              <span className="text-[#22D3EE]">
                {pluralize(activeBarSummary.runs, "run")}
              </span>{" "}
              ·{" "}
              <span className="text-[#FCA5A5]">
                {pluralize(activeBarSummary.wickets, "wicket")}
              </span>
            </span>
          ) : (
            <span className="text-[10px] text-[#9CA3AF]">
              Crimson bars indicate overs with a wicket.
            </span>
          )}
        </div>

        <svg
          viewBox="0 0 420 140"
          className="h-36 w-full select-none"
          role="img"
          aria-label="Runs per over bar chart"
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = 116 - ratio * 84;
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
            const barWidth = Math.min(48, slotWidth * 0.58);
            const x = 20 + overIdx * slotWidth + (slotWidth - barWidth) / 2;
            const barHeight =
              runs > 0 ? Math.max(7, (runs / maxOverRuns) * 80) : 3;
            const y = 116 - barHeight;
            const fill = !summary
              ? "rgba(255,255,255,0.07)"
              : hasWicket
                ? crimsonColor
                : cyanColor;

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
                <path
                  d={buildRoundedTopBarPath(x, y, barWidth, barHeight, 6)}
                  fill={fill}
                  opacity={summary ? 0.92 : 0.4}
                />

                {summary && (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(13, y - 6)}
                    textAnchor="middle"
                    fill="#F5F7FA"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {runs}
                  </text>
                )}

                <text
                  x={x + barWidth / 2}
                  y="133"
                  textAnchor="middle"
                  fill="#9AA7B8"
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
