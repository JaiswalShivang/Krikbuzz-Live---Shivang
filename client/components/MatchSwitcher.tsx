"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  Clock,
  Flame,
  Globe,
  Trophy,
} from "lucide-react";
import {
  MATCH_FORMAT_CATALOG,
  getFormatBadgeClasses,
  getMatchFormatMeta,
  type MatchFormatId,
} from "@/lib/matchFormats";
import { useMatchStore } from "@/store/useMatchStore";

function FormatIcon({ id }: { readonly id: MatchFormatId }) {
  switch (id) {
    case "demo-5ov":
      return <Activity className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case "t20-ind-aus":
      return <Trophy className="h-3.5 w-3.5 shrink-0 text-[#00E599]" />;
    case "ipl-super-over":
      return <Flame className="h-3.5 w-3.5 shrink-0 text-[#FF3B4E]" />;
    case "odi-ind-aus":
      return <Globe className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case "test-ind-aus":
      return <Clock className="h-3.5 w-3.5 shrink-0 text-[#E5D3A1]" />;
  }
}

export function MatchSwitcher() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedMatchId = useMatchStore((state) => state.selectedMatchId);
  const setSelectedMatchId = useMatchStore((state) => state.setSelectedMatchId);
  const activeMeta = getMatchFormatMeta(selectedMatchId);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative min-w-0 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select match format"
        className="inline-flex h-8 max-w-[146px] items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 text-[11px] font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/[0.09] cursor-pointer active:scale-[0.98] sm:max-w-[260px] sm:px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
      >
        <FormatIcon id={activeMeta.id} />
        <span className="truncate hidden sm:inline">{activeMeta.title}</span>
        <span className="truncate sm:hidden">{activeMeta.shortLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Available match formats"
          className="card-rise absolute top-[calc(100%+8px)] left-0 z-50 w-[290px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0D131D]/96 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:w-[330px]"
        >
          <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Select Match Format
          </div>
          <div className="space-y-0.5">
            {MATCH_FORMAT_CATALOG.map((item) => {
              const selected = item.id === selectedMatchId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedMatchId(item.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                    selected
                      ? "bg-white/[0.09] text-[#F3F6FA]"
                      : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04]">
                      <FormatIcon id={item.id} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {item.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                        {item.isLiveDemo && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00E599] animate-pulse" />
                        )}
                        <span className="truncate">{item.subtitle}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`hidden rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase sm:inline-flex ${getFormatBadgeClasses(item.badgeTone)}`}
                    >
                      {item.badgeText}
                    </span>
                    {selected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#00E599]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {selectedMatchId !== "demo-5ov" && (
            <div className="mt-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[10.5px] text-slate-400">
              Live WebSocket stays connected to 5-Over Demo in the background.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
