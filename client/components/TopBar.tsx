"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  LogOut,
  Play,
  User as UserIcon,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { MatchSwitcher } from "@/components/MatchSwitcher";
import { apiClient, ApiError } from "@/lib/apiClient";
import { MATCH_ID } from "@/lib/config";
import { useMatchStore } from "@/store/useMatchStore";

interface TopBarProps {
  readonly onSimulateOffline: () => void;
  readonly audioEnabled: boolean;
  readonly audioSpeaking: boolean;
  readonly audioLevels: readonly number[];
  readonly onToggleAudio: () => void;
}

export function TopBar({
  onSimulateOffline,
  audioEnabled,
  audioSpeaking,
  audioLevels,
  onToggleAudio,
}: TopBarProps) {
  const [simLoading, setSimLoading] = useState(false);
  const [wicketFlash, setWicketFlash] = useState(false);
  const lastWicketSeqRef = useRef<number>(0);

  const lastSeq = useMatchStore((state) => state.displayedLastSeq);
  const rawBalls = useMatchStore((state) => state.balls);
  const scorecard = useMatchStore((state) => state.displayedScorecard);
  const connectionStatus = useMatchStore((state) => state.connectionStatus);
  const wsLatencyMs = useMatchStore((state) => state.wsLatencyMs);
  const offlineCountdown = useMatchStore((state) => state.offlineCountdown);
  const user = useMatchStore((state) => state.user);
  const token = useMatchStore((state) => state.token);
  const wicketAlertsEnabled = useMatchStore((state) => state.wicketAlertsEnabled);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const clearAuth = useMatchStore((state) => state.clearAuth);
  const setWicketAlertsEnabled = useMatchStore(
    (state) => state.setWicketAlertsEnabled,
  );

  useEffect(() => {
    const latest = rawBalls.find((entry) => entry.seq === lastSeq) ?? null;
    if (!latest || !latest.isWicket || latest.seq <= lastWicketSeqRef.current) {
      return;
    }
    lastWicketSeqRef.current = latest.seq;
    setWicketFlash(true);
    const timer = setTimeout(() => setWicketFlash(false), 2000);
    return () => clearTimeout(timer);
  }, [rawBalls, lastSeq]);

  const battingTeam = (scorecard?.battingTeam ?? "IND").toUpperCase();
  const topHairlineColor = wicketFlash
    ? "#E11D48"
    : battingTeam === "IND"
      ? "#0066FF"
      : "#F5B800";

  const statusColor =
    connectionStatus === "LIVE"
      ? "text-[#00E599]"
      : connectionStatus === "RECONNECTING"
        ? "text-amber-400"
        : "text-rose-400";

  const statusDot =
    connectionStatus === "LIVE"
      ? "bg-[#00E599] animate-pulse"
      : connectionStatus === "RECONNECTING"
        ? "bg-amber-400 animate-pulse"
        : "bg-rose-400";

  const handleToggleAlerts = async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      return;
    }
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    if (Notification.permission === "granted") {
      setWicketAlertsEnabled(true);
      return;
    }
    if (Notification.permission === "denied") {
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      setWicketAlertsEnabled(true);
    }
  };

  const handleAdminSim = async () => {
    if (!token || simLoading) {
      return;
    }
    setSimLoading(true);
    try {
      await apiClient.simulateNextBall(MATCH_ID, token);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuth();
        openAuthModal("Session expired. Sign in again to continue.");
      }
    } finally {
      setSimLoading(false);
    }
  };

  const userInitial = user?.name.trim().charAt(0).toUpperCase() ?? "";

  return (
    <header className="sticky top-0 z-30 w-full border-b border-white/[0.08] bg-[#060709]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div
        className="h-[2px] w-full transition-colors duration-300"
        style={{ backgroundColor: topHairlineColor }}
        aria-hidden="true"
      />
      <div className="mx-auto flex h-12 w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="flex shrink-0 items-baseline gap-1 font-display text-lg font-extrabold tracking-tight sm:text-2xl">
            <span className="text-[#F3F6FA]">KRIKBUZZ</span>
            <span className="text-[#FF3B4E]">LIVE</span>
          </div>

          <MatchSwitcher />

          <div
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium md:inline-flex"
            role="status"
            aria-live="polite"
            title={`SEQ #${lastSeq}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} />
            <span className={`tracking-wide ${statusColor}`}>
              {connectionStatus}
            </span>
            <span className="text-white/20">·</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              {wsLatencyMs !== null ? `${wsLatencyMs}ms` : "--ms"}
            </span>
            <span className="hidden text-white/20 lg:inline">·</span>
            <span className="hidden font-mono text-[11px] tabular-nums text-slate-400 lg:inline">
              SEQ #{lastSeq}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label="Audio Commentary"
            title="Audio Commentary"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] lg:h-8 lg:w-8 xl:w-auto xl:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              audioEnabled
                ? "border-[#00E599]/45 bg-[#00E599]/12 text-[#00E599] shadow-[0_0_16px_-6px_rgba(0,229,153,0.65)]"
                : "border-white/[0.1] bg-[#0B0E14] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden whitespace-nowrap xl:inline">
              {audioEnabled ? "Audio Commentary" : "Audio"}
            </span>
            {audioEnabled && (
              <span className="hidden items-center gap-1.5 border-l border-[#00E599]/30 pl-2 text-[9px] font-bold tracking-wider uppercase text-[#00E599] xl:inline-flex">
                <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                  {audioLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-[1.5px] bg-[#00E599] transition-[height] duration-75"
                      style={{
                        height: `${Math.round(Math.max(2, (audioSpeaking ? lvl : 0.22) * 11))}px`,
                      }}
                    />
                  ))}
                </span>
                <span>ON AIR</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleAlerts()}
            aria-pressed={wicketAlertsEnabled}
            aria-label="Wicket Alerts"
            title="Wicket Alerts"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] xl:w-auto xl:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              wicketAlertsEnabled
                ? "border-[#00E599]/35 bg-[#00E599]/12 text-[#00E599]"
                : "border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            {wicketAlertsEnabled ? (
              <Bell className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <BellOff className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden whitespace-nowrap xl:inline">
              Wicket Alerts
            </span>
          </button>

          <button
            type="button"
            onClick={onSimulateOffline}
            disabled={offlineCountdown > 0}
            aria-label="Simulate 5s Offline"
            title="Simulate 5s Offline"
            className={`hidden h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed sm:inline-flex focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              offlineCountdown > 0
                ? "border-rose-500/40 bg-rose-500/15 px-2.5 text-rose-300"
                : "w-8 border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white xl:w-auto xl:px-2.5"
            }`}
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            {offlineCountdown > 0 ? (
              <span className="font-mono text-[11px] tabular-nums">
                {offlineCountdown}s
              </span>
            ) : (
              <span className="hidden whitespace-nowrap xl:inline">
                5s Offline
              </span>
            )}
          </button>

          {user?.role === "ADMIN" && (
            <button
              type="button"
              onClick={() => void handleAdminSim()}
              disabled={simLoading}
              aria-label="Admin Controls"
              title="Admin: Simulate next ball"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/12 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/22 disabled:opacity-50 cursor-pointer active:scale-[0.98] xl:w-auto xl:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/50"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              <span className="hidden whitespace-nowrap xl:inline">
                {simLoading ? "Bowling..." : "Admin Sim"}
              </span>
            </button>
          )}

          {user ? (
            <button
              type="button"
              onClick={clearAuth}
              aria-label="Account"
              title={`Account: ${user.name} (click to sign out)`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.05] px-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.1] cursor-pointer active:scale-[0.98] xl:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#00E599]/20 text-[10px] font-bold text-[#00E599]">
                {userInitial}
              </span>
              <span className="hidden max-w-[80px] truncate xl:inline">
                {user.name}
              </span>
              <LogOut className="h-3 w-3 shrink-0 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              aria-label="Sign In"
              title="Sign In"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.07] px-2 text-xs font-semibold text-[#F3F6FA] transition hover:bg-white/[0.12] cursor-pointer active:scale-[0.98] sm:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              <span className="hidden whitespace-nowrap sm:inline">
                Sign In
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
