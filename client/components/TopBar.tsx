"use client";

import { useState } from "react";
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
import { apiClient, ApiError } from "@/lib/apiClient";
import { MATCH_ID } from "@/lib/config";
import { useMatchStore } from "@/store/useMatchStore";

interface TopBarProps {
  readonly onSimulateOffline: () => void;
  readonly audioEnabled: boolean;
  readonly onToggleAudio: () => void;
}

export function TopBar({
  onSimulateOffline,
  audioEnabled,
  onToggleAudio,
}: TopBarProps) {
  const [simLoading, setSimLoading] = useState(false);

  const lastSeq = useMatchStore((state) => state.lastSeq);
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
    <header className="sticky top-0 z-30 h-12 w-full border-b border-white/[0.07] bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <span className="shrink-0 font-sans text-[15px] font-extrabold tracking-tight text-[#F3F6FA]">
            KRIKBUZZ
          </span>

          <div
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium"
            role="status"
            aria-live="polite"
            title={`SEQ #${lastSeq}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} />
            <span className={`tracking-wide ${statusColor}`}>
              {connectionStatus}
            </span>
            <span className="text-white/20">·</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {wsLatencyMs !== null ? `${wsLatencyMs}ms` : "--ms"}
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
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              audioEnabled
                ? "bg-[#00E599]/15 text-[#00E599]"
                : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleAlerts()}
            aria-pressed={wicketAlertsEnabled}
            aria-label="Wicket Alerts"
            title="Wicket Alerts"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              wicketAlertsEnabled
                ? "bg-[#00E599]/15 text-[#00E599]"
                : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
            }`}
          >
            {wicketAlertsEnabled ? (
              <Bell className="h-4 w-4" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onSimulateOffline}
            disabled={offlineCountdown > 0}
            aria-label="Simulate 5s Offline"
            title="Simulate 5s Offline"
            className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg transition cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              offlineCountdown > 0
                ? "bg-rose-500/15 px-2 text-rose-300"
                : "w-8 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 sm:w-auto sm:rounded-full sm:bg-white/[0.05] sm:px-2.5 sm:text-xs sm:font-medium sm:text-slate-300"
            }`}
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            {offlineCountdown > 0 ? (
              <span className="font-mono text-[11px] tabular-nums">
                {offlineCountdown}s
              </span>
            ) : (
              <span className="hidden whitespace-nowrap sm:inline">
                5s Offline
              </span>
            )}
          </button>

          {user?.role === "ADMIN" && (
            <button
              type="button"
              onClick={() => void handleAdminSim()}
              disabled={simLoading}
              aria-label="Admin Simulate"
              title="Admin Simulate"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 rounded-lg bg-amber-500/15 text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer sm:w-auto sm:rounded-full sm:px-2.5 sm:text-xs sm:font-semibold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/50"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              <span className="hidden whitespace-nowrap sm:inline">
                {simLoading ? "Bowling" : "Simulate"}
              </span>
            </button>
          )}

          {user ? (
            <button
              type="button"
              onClick={clearAuth}
              aria-label="Account"
              title={`Account: ${user.name} (click to sign out)`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.06] pl-1.5 pr-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.12] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#00E599]/20 text-[10px] font-bold text-[#00E599]">
                {userInitial}
              </span>
              <span className="hidden max-w-[88px] truncate md:inline">
                {user.name}
              </span>
              <LogOut className="h-3 w-3 shrink-0 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              aria-label="Account"
              title="Account"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 text-xs font-semibold text-[#F3F6FA] transition hover:bg-white/[0.14] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              <span className="hidden whitespace-nowrap sm:inline">
                Sign in
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
