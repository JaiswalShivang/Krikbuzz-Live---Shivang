"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  Compass,
  Download,
  LogOut,
  Play,
  User as UserIcon,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { IosInstallSheet } from "@/components/IosInstallSheet";
import { KrikbuzzLogoMark } from "@/components/KrikbuzzLogoMark";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { apiClient, ApiError } from "@/lib/apiClient";
import { useMatchStore } from "@/store/useMatchStore";

interface TopBarProps {
  readonly onSimulateOffline: () => void;
  readonly onOpenTour: () => void;
  readonly audioEnabled: boolean;
  readonly audioSpeaking: boolean;
  readonly audioLevels: readonly number[];
  readonly onToggleAudio: () => void;
}

export function TopBar({
  onSimulateOffline,
  onOpenTour,
  audioEnabled,
  audioSpeaking,
  audioLevels,
  onToggleAudio,
}: TopBarProps) {
  const [simLoading, setSimLoading] = useState(false);
  const [wicketFlash, setWicketFlash] = useState(false);
  const lastWicketSeqRef = useRef<number>(0);
  const { canShowInstall, iosSheetOpen, triggerInstall, closeIosSheet } =
    usePwaInstall();

  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const activeTab = useMatchStore((state) => state.activeTab);
  const setActiveTab = useMatchStore((state) => state.setActiveTab);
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

  const topHairlineColor = wicketFlash ? "#D91636" : "#F5B700";
  const isHome = activeTab === "HOME";

  const statusColor =
    connectionStatus === "LIVE"
      ? "text-[#F4F5F7]"
      : connectionStatus === "RECONNECTING"
        ? "text-[#F5B700]"
        : "text-[#FCA5A5]";

  const statusDot =
    connectionStatus === "LIVE"
      ? "bg-[#D91636] animate-pulse"
      : connectionStatus === "RECONNECTING"
        ? "bg-[#F5B700] animate-pulse"
        : "bg-[#D91636]";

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
    if (!token || simLoading || scorecard?.status === "COMPLETED") {
      return;
    }
    setSimLoading(true);
    try {
      await apiClient.simulateNextBall(activeMatchId, token);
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
    <header className="sticky top-0 z-30 w-full border-b border-white/[0.08] bg-[#07080B]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div
        className="h-[2px] w-full transition-colors duration-300"
        style={{ backgroundColor: topHairlineColor }}
        aria-hidden="true"
      />
      <div className="flex h-12 w-full items-center justify-between gap-2 px-3 lg:h-14 lg:px-6">
        <div className="flex h-full min-w-0 shrink items-center gap-3 lg:gap-5">
          <button
            type="button"
            onClick={onOpenTour}
            aria-label="Open broadcast tour"
            title="Open broadcast tour"
            className="flex shrink-0 items-center rounded-lg transition hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
          >
            <KrikbuzzLogoMark
              badgeSize={28}
              wordmarkSizeClass="text-[17px] lg:text-[20px]"
            />
          </button>

          <div
            className="hidden h-full shrink-0 items-center gap-1 lg:flex"
            role="group"
            aria-label="Primary view"
          >
            <button
              type="button"
              onClick={() => setActiveTab("HOME")}
              aria-pressed={isHome}
              className={`relative flex h-14 items-center px-3 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                isHome ? "text-[#F4F5F7]" : "text-[#9CA3AF] hover:text-[#F4F5F7]"
              }`}
            >
              <span>Home</span>
              {isHome && (
                <span
                  className="pointer-events-none absolute right-2 bottom-0 left-2 h-[2px] bg-[#F5B700] shadow-[0_0_10px_rgba(245,183,0,0.5)]"
                  aria-hidden="true"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("LIVE FEED")}
              aria-pressed={!isHome}
              className={`relative flex h-14 items-center px-3 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                !isHome ? "text-[#F4F5F7]" : "text-[#9CA3AF] hover:text-[#F4F5F7]"
              }`}
            >
              <span>Live</span>
              {!isHome && (
                <span
                  className="pointer-events-none absolute right-2 bottom-0 left-2 h-[2px] bg-[#F5B700] shadow-[0_0_10px_rgba(245,183,0,0.5)]"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          <div
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.08] bg-[#101218] px-3 py-1 font-mono text-[11px] text-[#9CA3AF] md:inline-flex"
            role="status"
            aria-live="polite"
            title={`SEQ #${lastSeq}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} />
            <span className={`font-semibold tracking-wide ${statusColor}`}>
              {connectionStatus === "LIVE" && scorecard?.status === "COMPLETED"
                ? "SYNCED"
                : connectionStatus}
            </span>
            <span className="text-white/20">·</span>
            <span className="tabular-nums text-[#F4F5F7]">
              {wsLatencyMs !== null ? `${wsLatencyMs}ms` : "--ms"}
            </span>
            <span className="hidden text-white/20 xl:inline">·</span>
            <span className="hidden tabular-nums text-[#9CA3AF] xl:inline">
              SEQ #{lastSeq}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
          {canShowInstall && (
            <button
              type="button"
              onClick={() => void triggerInstall()}
              aria-label="Install App"
              title="Install App"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-[#22D3EE]/45 bg-[#22D3EE]/12 px-2 text-[11px] font-semibold text-[#22D3EE] transition hover:bg-[#22D3EE]/20 cursor-pointer active:scale-[0.98] lg:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]/60"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenTour}
            aria-label="Showcase Tour"
            title="Showcase Tour"
            className="hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] px-3 text-xs font-medium text-[#E5E7EB] transition hover:border-white/20 hover:text-white cursor-pointer active:scale-[0.98] sm:inline-flex focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
          >
            <Compass className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
            <span className="hidden whitespace-nowrap xl:inline">Tour</span>
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label="Audio Commentary"
            title="Audio Commentary"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] lg:h-9 lg:w-auto lg:px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
              audioEnabled
                ? "border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]"
                : "border-white/[0.08] bg-[#101218] text-[#E5E7EB] hover:border-white/20 hover:text-white"
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
            )}
            <span className="hidden whitespace-nowrap lg:inline">
              {audioEnabled ? "ON AIR" : "Audio"}
            </span>
            {audioEnabled && (
              <span className="hidden items-center gap-[2px] lg:inline-flex" aria-hidden="true">
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-[1.5px] bg-[#22D3EE] transition-[height] duration-75"
                    style={{
                      height: `${Math.round(Math.max(2, (audioSpeaking ? lvl : 0.22) * 11))}px`,
                    }}
                  />
                ))}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleAlerts()}
            aria-pressed={wicketAlertsEnabled}
            aria-label="Wicket Alerts"
            title="Wicket Alerts"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] lg:h-9 lg:w-auto lg:px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
              wicketAlertsEnabled
                ? "border-[#F5B700]/45 bg-[#F5B700]/12 text-[#F5B700]"
                : "border-white/[0.08] bg-[#101218] text-[#E5E7EB] hover:border-white/20 hover:text-white"
            }`}
          >
            {wicketAlertsEnabled ? (
              <Bell className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <BellOff className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
            )}
            <span className="hidden whitespace-nowrap lg:inline">Alerts</span>
          </button>

          {!isHome && (
            <button
              type="button"
              onClick={onSimulateOffline}
              disabled={offlineCountdown > 0}
              aria-label="Simulate 5s Offline"
              title="Simulate 5s Offline"
              className={`hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed sm:inline-flex focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                offlineCountdown > 0
                  ? "border-[#D91636]/55 bg-[#D91636]/18 px-3 text-[#FCA5A5]"
                  : "border-white/[0.08] bg-[#101218] px-3 text-[#E5E7EB] hover:border-white/20 hover:text-white"
              }`}
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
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
          )}

          {user?.role === "ADMIN" && scorecard?.status !== "COMPLETED" && (
            <button
              type="button"
              onClick={() => void handleAdminSim()}
              disabled={simLoading}
              aria-label="Admin Controls"
              title="Admin: Simulate next ball"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#F5B700]/45 bg-[#F5B700]/14 px-2.5 text-xs font-semibold text-[#F5B700] transition hover:bg-[#F5B700]/24 disabled:opacity-50 cursor-pointer active:scale-[0.98] lg:px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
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
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101218] px-2 text-xs font-medium text-[#F4F5F7] transition hover:border-white/20 cursor-pointer active:scale-[0.98] lg:h-9 lg:px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F5B700] text-[10px] font-bold text-[#07080B]">
                {userInitial}
              </span>
              <span className="hidden max-w-[120px] truncate lg:inline">
                {user.name}
              </span>
              <LogOut className="h-3 w-3 shrink-0 text-[#9CA3AF]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              aria-label="Sign In"
              title="Sign In"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#F5B700] px-3 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer active:scale-[0.98] lg:h-9 lg:px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0 sm:hidden lg:block" />
              <span className="whitespace-nowrap">Sign In</span>
            </button>
          )}
        </div>
      </div>
      <IosInstallSheet open={iosSheetOpen} onClose={closeIosSheet} />
    </header>
  );
}
