"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Trophy,
  X,
} from "lucide-react";
import { ClassicMatchesGrid } from "@/components/ClassicMatchesGrid";
import { CountryFlag } from "@/components/CountryFlag";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { pluralize } from "@/lib/formatHelpers";
import { getTeamMeta } from "@/lib/teamMeta";
import { computeWinProbability } from "@/lib/winProbability";
import type { PredictionBucket } from "@/types/krikbuzz";

export interface LiveDestinationOptions {
  readonly tab?: "predict" | "chat" | "ask";
  readonly drawerTab?: "scorecard" | "graphs" | "overs" | "squads";
  readonly preselectBucket?: PredictionBucket;
  readonly askPrompt?: string;
  readonly focusChat?: boolean;
}

interface HomeHubViewProps {
  readonly onNavigate: (options?: LiveDestinationOptions) => void;
}

interface SecondaryFixture {
  readonly id: string;
  readonly kind: "RESULT" | "UPCOMING" | "SCHEDULED";
  readonly badge: string;
  readonly series: string;
  readonly teamACode: string;
  readonly teamAName: string;
  readonly teamAScore?: string;
  readonly teamBCode: string;
  readonly teamBName: string;
  readonly teamBScore?: string;
  readonly footer: string;
  readonly label: string;
}

interface StandingRow {
  readonly pos: number;
  readonly code: string;
  readonly name: string;
  readonly played: number;
  readonly won: number;
  readonly lost: number;
  readonly nrr: string;
  readonly pts: number;
  readonly active?: boolean;
}

const SECONDARY_FIXTURES: readonly SecondaryFixture[] = [
  {
    id: "nz-vs-pak",
    kind: "RESULT",
    badge: "RESULT",
    series: "T5 Thriller",
    teamACode: "NZ",
    teamAName: "New Zealand",
    teamAScore: "68/3 (5.0)",
    teamBCode: "PAK",
    teamBName: "Pakistan",
    teamBScore: "65/4 (5.0)",
    footer: "New Zealand won by 3 runs",
    label: "NZ vs PAK",
  },
  {
    id: "eng-vs-sa",
    kind: "UPCOMING",
    badge: "TONIGHT · 8 PM",
    series: "T20 Clash",
    teamACode: "ENG",
    teamAName: "England",
    teamBCode: "SA",
    teamBName: "South Africa",
    footer: "Starts in 12h · Set reminder",
    label: "ENG vs SA",
  },
  {
    id: "wi-vs-ban",
    kind: "UPCOMING",
    badge: "TOMORROW",
    series: "Night Series",
    teamACode: "WI",
    teamAName: "West Indies",
    teamBCode: "BAN",
    teamBName: "Bangladesh",
    footer: "Starts tomorrow · Set reminder",
    label: "WI vs BAN",
  },
  {
    id: "sl-vs-afg",
    kind: "SCHEDULED",
    badge: "FRI · 7 PM",
    series: "Asia Warmup",
    teamACode: "SL",
    teamAName: "Sri Lanka",
    teamBCode: "AFG",
    teamBName: "Afghanistan",
    footer: "Scheduled · Set reminder",
    label: "SL vs AFG",
  },
];

const STANDINGS: readonly StandingRow[] = [
  { pos: 1, code: "IND", name: "India", played: 3, won: 3, lost: 0, nrr: "+1.84", pts: 6, active: true },
  { pos: 2, code: "NZ", name: "New Zealand", played: 3, won: 2, lost: 1, nrr: "+0.62", pts: 4 },
  { pos: 3, code: "AUS", name: "Australia", played: 3, won: 2, lost: 1, nrr: "+0.41", pts: 4, active: true },
  { pos: 4, code: "PAK", name: "Pakistan", played: 3, won: 1, lost: 2, nrr: "-0.35", pts: 2 },
];

export function HomeHubView({ onNavigate }: HomeHubViewProps) {
  const view = useActiveMatchView();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [reminders, setReminders] = useState<Readonly<Record<string, boolean>>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showReminderToast = (text: string) => {
    setToast(text);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2600);
  };

  const handleFixtureClick = (item: SecondaryFixture) => {
    if (item.kind === "RESULT") {
      setResultModalOpen(true);
      return;
    }
    setReminders((prev) => {
      const nextSet = !prev[item.id];
      showReminderToast(
        nextSet
          ? `Reminder set for ${item.label}`
          : `Reminder removed for ${item.label}`,
      );
      return { ...prev, [item.id]: nextSet };
    });
  };

  const scrollCarousel = (direction: "left" | "right") => {
    if (!carouselRef.current) {
      return;
    }
    const delta = direction === "left" ? -300 : 300;
    carouselRef.current.scrollBy({ left: delta, behavior: "smooth" });
  };

  const { scorecard, teamA, teamB, totalOvers } = view;
  const activeInnings = scorecard?.currentInnings ?? 1;
  const battingTeam = scorecard?.battingTeam ?? teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? teamB;
  const isCompleted = scorecard?.status === "COMPLETED";

  const battingMeta = getTeamMeta(battingTeam);
  const bowlingMeta = getTeamMeta(bowlingTeam);
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1) ?? null;

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const oversText = scorecard?.overs ?? "0.0";

  const winProb = useMemo(
    () => computeWinProbability(scorecard, teamA, teamB, totalOvers),
    [scorecard, teamA, teamB, totalOvers],
  );

  const cardIndScore = (() => {
    const inn = scorecard?.innings.find(
      (e) => e.battingTeam.toUpperCase() === teamA.toUpperCase(),
    );
    if (!inn) {
      return `${runs}/${wickets} (${oversText})`;
    }
    return `${inn.runs}/${inn.wickets} (${inn.overs})`;
  })();

  const cardAusScore = (() => {
    const inn = scorecard?.innings.find(
      (e) => e.battingTeam.toUpperCase() === teamB.toUpperCase(),
    );
    if (
      !inn ||
      (inn.legalBalls === 0 && inn.runs === 0 && inn.innings === 2 && !inn.isCompleted)
    ) {
      return "yet to bat";
    }
    return `${inn.runs}/${inn.wickets} (${inn.overs})`;
  })();

  const winCaptionRight =
    isCompleted && scorecard?.resultText
      ? scorecard.resultText
      : activeInnings === 2 &&
          firstInnings?.isCompleted &&
          winProb.runsNeeded !== null
        ? `${battingMeta.fullName} need ${pluralize(winProb.runsNeeded, "run")} off ${pluralize(winProb.ballsRemaining, "ball")}`
        : scorecard && scorecard.legalBalls === 0 && scorecard.runs === 0
          ? "Waiting for first ball"
          : "First innings in progress";

  return (
    <div className="slim-scroll w-full bg-[#07080B] pb-4 lg:flex-1 lg:overflow-y-auto lg:pb-6">
      {toast && (
        <div
          className="toast-pop fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-lg border border-[#F5B700]/45 bg-[#101218]/96 px-4 py-2 text-xs font-semibold text-[#F5B700] shadow-lg backdrop-blur-md lg:bottom-6"
          role="status"
          aria-live="polite"
        >
          <Bell className="h-3.5 w-3.5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <h1 className="sr-only">
        Krikbuzz Live — {battingMeta.fullName} vs {bowlingMeta.fullName} Matchday Portal
      </h1>

      <section
        aria-label="Matches strip"
        className="mx-auto w-full max-w-[1280px] px-4 pt-5 lg:px-6"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold tracking-tight text-[#F4F5F7]">
            Matches
          </h2>
          <div className="hidden items-center gap-1.5 sm:flex xl:hidden">
            <button
              type="button"
              onClick={() => scrollCarousel("left")}
              aria-label="Scroll matches left"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#101218] text-[#9CA3AF] transition hover:border-white/20 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel("right")}
              aria-label="Scroll matches right"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#101218] text-[#9CA3AF] transition hover:border-white/20 hover:text-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex snap-x snap-proximity items-stretch gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ touchAction: "pan-x pan-y" }}
        >
          <button
            type="button"
            onClick={() => onNavigate()}
            className="flex min-w-[248px] shrink-0 snap-start flex-col justify-between rounded-xl border border-[#F5B700]/65 bg-[#131620] p-3.5 text-left shadow-[0_0_24px_rgba(245,183,0,0.08)] transition-all hover:border-[#F5B700] cursor-pointer xl:min-w-0 xl:flex-1"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                {isCompleted ? (
                  <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4F5F7] uppercase">
                    RESULT
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] bg-[#D91636] px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    <span>LIVE</span>
                  </span>
                )}
                <span className="truncate font-mono text-[10.5px] text-[#9CA3AF]">
                  Krikbuzz Cup
                </span>
              </div>

              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F4F5F7]">
                    <CountryFlag code="IND" size="sm" />
                    <span className="truncate">India</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#F4F5F7]">
                    {cardIndScore}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F4F5F7]">
                    <CountryFlag code="AUS" size="sm" />
                    <span className="truncate">Australia</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#9CA3AF]">
                    {cardAusScore}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
              <span className="truncate font-medium text-[#F5B700]">
                {winCaptionRight}
              </span>
              <span className="shrink-0 font-mono font-semibold text-[#22D3EE]">
                Open →
              </span>
            </div>
          </button>

          {SECONDARY_FIXTURES.map((item) => {
            const reminded = Boolean(reminders[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleFixtureClick(item)}
                className="flex min-w-[244px] shrink-0 snap-start flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101218] p-3.5 text-left transition-all hover:border-white/20 cursor-pointer xl:min-w-0 xl:flex-1"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-white/[0.12] bg-[#171B24] px-2 py-0.5 font-mono text-[10px] font-bold text-[#9CA3AF] uppercase">
                      {item.badge}
                    </span>
                    <span className="truncate font-mono text-[10.5px] text-[#9CA3AF]">
                      {item.series}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F4F5F7]">
                        <CountryFlag code={item.teamACode} size="sm" />
                        <span className="truncate">{item.teamAName}</span>
                      </span>
                      {item.teamAScore && (
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#E5E7EB]">
                          {item.teamAScore}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F4F5F7]">
                        <CountryFlag code={item.teamBCode} size="sm" />
                        <span className="truncate">{item.teamBName}</span>
                      </span>
                      {item.teamBScore && (
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#9CA3AF]">
                          {item.teamBScore}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px] text-[#9CA3AF]">
                  <span className="truncate">
                    {item.kind === "RESULT"
                      ? item.footer
                      : reminded
                        ? "Reminder active · Tap to clear"
                        : item.footer}
                  </span>
                  {item.kind !== "RESULT" && (
                    <Bell
                      className={`h-3.5 w-3.5 shrink-0 ${
                        reminded ? "text-[#F5B700]" : "text-[#9CA3AF]"
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section
        aria-label="Matchday command and standings"
        className="mx-auto mt-5 grid w-full max-w-[1280px] grid-cols-1 gap-5 px-4 lg:grid-cols-12 lg:px-6"
      >
        <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/[0.09] bg-[#101218] p-4 sm:p-5 lg:col-span-7">
          <div
            className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#F5B700]/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isCompleted ? (
                  <span className="rounded-[4px] border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4F5F7] uppercase">
                    Result
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#D91636] px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    <span>Live</span>
                  </span>
                )}
                <span className="font-mono text-[10.5px] font-medium text-[#9CA3AF] uppercase">
                  Krikbuzz Cup · {totalOvers} Overs
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#F5B700]">
                {battingTeam} {runs}/{wickets} ({oversText} ov)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <CountryFlag code={teamA} size="md" />
                <span className="font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase">
                  India
                </span>
              </div>
              <span className="font-mono text-xs font-bold text-[#9CA3AF]">
                VS
              </span>
              <div className="flex items-center gap-2">
                <CountryFlag code={teamB} size="md" />
                <span className="font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase">
                  Australia
                </span>
              </div>
            </div>

            <p
              className="mt-3 text-sm leading-relaxed text-[#D1D5DB]"
              aria-live="polite"
              aria-atomic="true"
            >
              {winCaptionRight} — follow ball-by-ball commentary, live pitch
              tracking, over predictions, and match Q&amp;A.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0E14] px-3 py-2">
                <div className="font-mono text-[9.5px] text-[#9CA3AF] uppercase">
                  India
                </div>
                <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[#F4F5F7]">
                  {cardIndScore}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0E14] px-3 py-2">
                <div className="font-mono text-[9.5px] text-[#9CA3AF] uppercase">
                  Australia
                </div>
                <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[#E5E7EB]">
                  {cardAusScore}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0E14] px-3 py-2">
                <div className="font-mono text-[9.5px] text-[#9CA3AF] uppercase">
                  Win Prob
                </div>
                <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[#22D3EE]">
                  {winProb.battingTeam} {winProb.battingPct}%
                </div>
              </div>
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
            <span className="font-mono text-[11px] text-[#9CA3AF]">
              Ball-by-ball telemetry · Live chat · Predictions
            </span>
            <button
              type="button"
              onClick={() => onNavigate()}
              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F5B700] px-5 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer active:scale-[0.98] sm:w-auto"
            >
              <span>Watch Live Match</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.09] bg-[#101218] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight text-[#F4F5F7]">
              Krikbuzz Cup · Standings
            </h2>
            <span className="font-mono text-[10.5px] font-semibold text-[#F5B700] uppercase">
              TOP 2 QUALIFY
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono text-[10px] text-[#9CA3AF] uppercase">
                  <th className="py-2 pr-2 font-medium">#</th>
                  <th className="py-2 pr-2 font-medium">Team</th>
                  <th className="px-2 py-2 text-right font-medium">P</th>
                  <th className="px-2 py-2 text-right font-medium">W</th>
                  <th className="px-2 py-2 text-right font-medium">NRR</th>
                  <th className="py-2 pl-2 text-right font-medium">PTS</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {STANDINGS.map((row) => {
                  const isCutoff = row.pos === 2;
                  const isNegative = row.nrr.startsWith("-");
                  return (
                    <tr
                      key={row.code}
                      className={`text-[#E5E7EB] ${
                        isCutoff
                          ? "border-b border-dashed border-[#F5B700]/45"
                          : "border-b border-white/[0.06] last:border-b-0"
                      }`}
                    >
                      <td className="py-2.5 pr-2 text-[#9CA3AF]">{row.pos}</td>
                      <td className="py-2.5 pr-2 font-sans">
                        <span className="flex items-center gap-2 font-semibold text-[#F4F5F7]">
                          <CountryFlag code={row.code} size="sm" />
                          <span>{row.name}</span>
                          {row.active && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-[#D91636]"
                              title="Playing live"
                              aria-label="Playing live"
                            />
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right text-[#9CA3AF]">
                        {row.played}
                      </td>
                      <td className="px-2 py-2.5 text-right">{row.won}</td>
                      <td
                        className={`px-2 py-2.5 text-right ${
                          isNegative ? "text-[#FCA5A5]" : "text-[#22D3EE]"
                        }`}
                      >
                        {row.nrr}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-bold text-[#F5B700]">
                        {row.pts}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#D91636]"
                aria-hidden="true"
              />
              <span>Playing live</span>
            </span>
            <span>Dashed line marks qualification cutoff</span>
          </div>
        </div>
      </section>

      <ClassicMatchesGrid />

      {resultModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nz-pak-result-title"
        >
          <div className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#101218] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-white/[0.12] bg-[#171B24] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F5B700] uppercase">
                  <Trophy className="h-3 w-3" />
                  <span>FINAL RESULT</span>
                </span>
                <h2
                  id="nz-pak-result-title"
                  className="mt-2 font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase"
                >
                  New Zealand vs Pakistan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setResultModalOpen(false)}
                aria-label="Close result summary"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#171B24] text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-lg border border-white/[0.08] bg-[#0B0D12] p-3.5 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between text-[#F4F5F7]">
                <span className="flex items-center gap-2 font-bold">
                  <CountryFlag code="NZ" size="sm" />
                  <span>New Zealand</span>
                </span>
                <span className="font-bold">68/3 (5.0 ov)</span>
              </div>
              <div className="flex items-center justify-between text-[#9CA3AF]">
                <span className="flex items-center gap-2">
                  <CountryFlag code="PAK" size="sm" />
                  <span>Pakistan</span>
                </span>
                <span>65/4 (5.0 ov)</span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#E5E7EB]">
              New Zealand defended 68 in a nail-biting final over, restricting
              Pakistan to 65/4 to seal a 3-run classic T5 victory.
            </p>

            <button
              type="button"
              onClick={() => setResultModalOpen(false)}
              className="mt-4 h-9 w-full rounded-lg bg-[#F5B700] text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer"
            >
              Back to Matchday Portal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
