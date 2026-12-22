"use client";

import { useMemo } from "react";
import type { BallRecord } from "@/types/krikbuzz";

interface InningsWormSparklineProps {
  readonly balls: readonly BallRecord[];
  readonly totalOvers: number;
  readonly currentInnings: number;
  readonly battingTeam: string;
}

function buildCumulativeSeries(
  balls: readonly BallRecord[],
  innings: number,
  maxOvers: number,
): readonly number[] {
  const perOver = new Array<number>(maxOvers).fill(0);
  let hasData = false;
  let maxOverSeen = 0;

  for (const ball of balls) {
    if (ball.innings !== innings) {
      continue;
    }
    hasData = true;
    const idx = Math.max(0, Math.min(maxOvers - 1, ball.over));
    perOver[idx] = (perOver[idx] ?? 0) + ball.runs + ball.extras;
    if (idx > maxOverSeen) {
      maxOverSeen = idx;
    }
  }

  if (!hasData) {
    return [];
  }

  const series: number[] = [0];
  let running = 0;
  for (let i = 0; i <= maxOverSeen; i += 1) {
    running += perOver[i] ?? 0;
    series.push(running);
  }
  return series;
}

export function InningsWormSparkline({
  balls,
  totalOvers,
  currentInnings,
  battingTeam,
}: InningsWormSparklineProps) {
  const { inn1, inn2, maxVal } = useMemo(() => {
    const s1 = buildCumulativeSeries(balls, 1, totalOvers);
    const s2 = buildCumulativeSeries(balls, 2, totalOvers);
    const peak = Math.max(10, ...s1, ...s2);
    return { inn1: s1, inn2: s2, maxVal: peak };
  }, [balls, totalOvers]);

  const width = 160;
  const height = 40;
  const padX = 4;
  const padY = 4;

  const toPoints = (series: readonly number[]): string => {
    if (series.length === 0) {
      return "";
    }
    return series
      .map((val, idx) => {
        const x = padX + (idx / Math.max(1, totalOvers)) * (width - padX * 2);
        const y = height - padY - (val / maxVal) * (height - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  const activeSeries = currentInnings === 2 && inn2.length > 0 ? inn2 : inn1;
  const lastVal = activeSeries.length > 0 ? activeSeries[activeSeries.length - 1]! : 0;
  const lastX =
    activeSeries.length > 0
      ? padX + ((activeSeries.length - 1) / Math.max(1, totalOvers)) * (width - padX * 2)
      : padX;
  const lastY =
    height - padY - (lastVal / maxVal) * (height - padY * 2);

  const activeColor =
    battingTeam.toUpperCase() === "IND" ? "#0066FF" : "#F5B800";

  return (
    <div className="flex flex-col items-center gap-1" aria-label="Innings momentum worm">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible"
        role="img"
        aria-label="Innings run progression sparkline"
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
        {inn1.length > 1 && (
          <polyline
            fill="none"
            stroke={currentInnings === 2 ? "rgba(243,246,250,0.38)" : activeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={toPoints(inn1)}
          />
        )}
        {inn2.length > 1 && (
          <polyline
            fill="none"
            stroke={activeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={toPoints(inn2)}
          />
        )}
        {activeSeries.length > 0 && (
          <circle cx={lastX} cy={lastY} r="2.75" fill={activeColor} />
        )}
      </svg>
      <div className="flex items-center gap-2 font-mono text-[9.5px] tracking-wider uppercase text-slate-400">
        <span>WORM</span>
        {inn1.length > 1 && <span className="text-slate-300">I1</span>}
        {inn2.length > 1 && <span style={{ color: activeColor }}>I2</span>}
      </div>
    </div>
  );
}
