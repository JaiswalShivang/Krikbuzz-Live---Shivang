"use client";

import { useMemo } from "react";
import type { BallRecord } from "@/types/krikbuzz";

interface InningsWormSparklineProps {
  readonly balls: readonly BallRecord[];
  readonly totalOvers: number;
  readonly currentInnings: number;
  readonly battingTeam: string;
  readonly compact?: boolean;
}

interface WormPoint {
  readonly xIdx: number;
  readonly runs: number;
}

function buildCumulativeSeries(
  balls: readonly BallRecord[],
  innings: number,
  maxOvers: number,
): { readonly points: readonly WormPoint[]; readonly wicketDots: readonly WormPoint[] } {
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

  const points: WormPoint[] = [{ xIdx: 0, runs: 0 }];
  const wicketDots: WormPoint[] = [];
  let running = 0;
  for (let i = 0; i <= maxOverSeen; i += 1) {
    running += perOver[i] ?? 0;
    const pt = { xIdx: i + 1, runs: running };
    points.push(pt);
    const wCount = wicketsByOver[i] ?? 0;
    if (wCount > 0) {
      wicketDots.push(pt);
    }
  }

  return { points, wicketDots };
}

export function InningsWormSparkline({
  balls,
  totalOvers,
  currentInnings,
  battingTeam,
  compact = false,
}: InningsWormSparklineProps) {
  const { inn1, inn2, maxVal } = useMemo(() => {
    const s1 = buildCumulativeSeries(balls, 1, totalOvers);
    const s2 = buildCumulativeSeries(balls, 2, totalOvers);
    const allRuns = [
      ...s1.points.map((p) => p.runs),
      ...s2.points.map((p) => p.runs),
    ];
    const peak = Math.max(20, ...allRuns);
    return { inn1: s1, inn2: s2, maxVal: peak };
  }, [balls, totalOvers]);

  const width = 320;
  const height = compact ? 28 : 46;
  const padL = 6;
  const padR = 6;
  const padT = 5;
  const padB = compact ? 4 : 13;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (xIdx: number) => padL + (xIdx / Math.max(1, totalOvers)) * plotW;
  const toY = (runs: number) => padT + plotH - (runs / maxVal) * plotH;

  const toPointsAttr = (pts: readonly WormPoint[]) =>
    pts.map((p) => `${toX(p.xIdx).toFixed(1)},${toY(p.runs).toFixed(1)}`).join(" ");

  const buildAreaPath = (pts: readonly WormPoint[]): string => {
    if (pts.length < 2) {
      return "";
    }
    const base = padT + plotH;
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.xIdx).toFixed(1)},${toY(p.runs).toFixed(1)}`)
      .join(" ");
    return `${line} L${toX(last.xIdx).toFixed(1)},${base.toFixed(1)} L${toX(first.xIdx).toFixed(1)},${base.toFixed(1)} Z`;
  };

  const activeSeries =
    currentInnings === 2 && inn2.points.length > 0 ? inn2 : inn1;
  const lastPoint =
    activeSeries.points.length > 0
      ? activeSeries.points[activeSeries.points.length - 1]!
      : null;

  const isInd = battingTeam.toUpperCase() === "IND";
  const activeColor = isInd ? "#3B82F6" : "#F5B800";
  const gradId = `worm-area-${isInd ? "ind" : "aus"}-${compact ? "m" : "d"}`;

  return (
    <div className="w-full" aria-label="Innings momentum worm">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className={`w-full overflow-visible ${compact ? "h-[28px]" : "h-[46px]"}`}
        role="img"
        aria-label="Innings run progression chart"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={activeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={activeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        <line
          x1={padL}
          y1={padT + plotH * 0.5}
          x2={width - padR}
          y2={padT + plotH * 0.5}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <line
          x1={padL}
          y1={padT + plotH}
          x2={width - padR}
          y2={padT + plotH}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        {!compact &&
          Array.from({ length: totalOvers }, (_, idx) => {
            const x = toX(idx + 1);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 1}
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  Ov {idx + 1}
                </text>
              </g>
            );
          })}

        {activeSeries.points.length > 1 && (
          <path d={buildAreaPath(activeSeries.points)} fill={`url(#${gradId})`} />
        )}

        {inn1.points.length > 1 && (
          <polyline
            fill="none"
            stroke={currentInnings === 2 ? "#94A3B8" : activeColor}
            strokeWidth={currentInnings === 2 ? "1.75" : "2.5"}
            strokeDasharray={currentInnings === 2 ? "4 3" : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={toPointsAttr(inn1.points)}
          />
        )}

        {inn2.points.length > 1 && (
          <polyline
            fill="none"
            stroke={activeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={toPointsAttr(inn2.points)}
          />
        )}

        {activeSeries.wicketDots.map((pt, i) => (
          <circle
            key={`w-${pt.xIdx}-${i}`}
            cx={toX(pt.xIdx)}
            cy={toY(pt.runs)}
            r="3"
            fill="#E11D48"
            stroke="#060709"
            strokeWidth="1"
          />
        ))}

        {lastPoint && (
          <circle
            cx={toX(lastPoint.xIdx)}
            cy={toY(lastPoint.runs)}
            r="3.2"
            fill={activeColor}
            stroke="#FFFFFF"
            strokeWidth="1"
          />
        )}
      </svg>
    </div>
  );
}
