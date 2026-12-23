"use client";

import { ArrowUpRight, Radio, X } from "lucide-react";
import { pluralize } from "@/lib/formatHelpers";
import { useMatchStore } from "@/store/useMatchStore";

interface WhileYouWereAwayBannerProps {
  readonly onJumpToLatest: () => void;
}

export function WhileYouWereAwayBanner({
  onJumpToLatest,
}: WhileYouWereAwayBannerProps) {
  const recap = useMatchStore((state) => state.recapSummary);
  const dismissRecapSummary = useMatchStore(
    (state) => state.dismissRecapSummary,
  );

  if (!recap) {
    return null;
  }

  const details: string[] = [
    `${pluralize(recap.ballCount, "ball")} bowled, ${pluralize(recap.runs, "run")} scored`,
  ];
  if (recap.sixes > 0) {
    details.push(pluralize(recap.sixes, "six", "sixes"));
  }
  if (recap.fours > 0) {
    details.push(pluralize(recap.fours, "four"));
  }
  if (recap.wickets > 0) {
    details.push(pluralize(recap.wickets, "wicket"));
  }
  details.push(`Now ${recap.scoreLabel}`);

  return (
    <div
      key={recap.id}
      role="status"
      aria-live="polite"
      className="toast-pop flex w-full flex-col gap-1.5 border-b border-[#00E599]/25 bg-[#081512] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-5 sm:py-1.5"
    >
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:justify-start">
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#00E599]/35 bg-[#00E599]/12 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#00E599]">
          <Radio className="h-2.5 w-2.5" />
          <span>While You Were Away</span>
        </span>
        <span className="hidden min-w-0 truncate text-[11.5px] text-zinc-100 sm:inline">
          {details.join(" · ")}
        </span>
        <div className="flex shrink-0 items-center gap-1 sm:hidden">
          <button
            type="button"
            onClick={() => {
              onJumpToLatest();
              dismissRecapSummary();
            }}
            className="inline-flex items-center gap-1 rounded border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase text-white transition hover:bg-white/[0.12] cursor-pointer"
          >
            <span>Latest</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={dismissRecapSummary}
            aria-label="Dismiss recap"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <span className="text-[11px] leading-snug text-zinc-100 sm:hidden">
        {details.join(" · ")}
      </span>

      <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
        <button
          type="button"
          onClick={() => {
            onJumpToLatest();
            dismissRecapSummary();
          }}
          className="inline-flex items-center gap-1 rounded border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase text-white transition hover:bg-white/[0.12] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
        >
          <span>Jump to latest</span>
          <ArrowUpRight className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={dismissRecapSummary}
          aria-label="Dismiss recap"
          className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition hover:bg-white/[0.08] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
