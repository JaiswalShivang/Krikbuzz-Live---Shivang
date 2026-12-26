"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Download,
  LogOut,
  Play,
  User as UserIcon,
  WifiOff,
  X,
} from "lucide-react";
import { IosInstallSheet } from "@/components/IosInstallSheet";
import { KrikbuzzLogoMark } from "@/components/KrikbuzzLogoMark";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { apiClient, ApiError } from "@/lib/apiClient";
import {
  subscribeWicketPush,
  unsubscribeWicketPush,
} from "@/lib/pushClient";
import { isIosSafariBrowser } from "@/lib/pwaInstall";
import { useMatchStore } from "@/store/useMatchStore";

interface TopBarProps {
  readonly onSimulateOffline: () => void;
  readonly onOpenTour: () => void;
}

export function TopBar({
  onSimulateOffline,
  onOpenTour,
}: TopBarProps) {
  const [simLoading, setSimLoading] = useState(false);
  const [wicketFlash, setWicketFlash] = useState(false);
  const [alertHint, setAlertHint] = useState<string | null>(null);
  const lastWicketSeqRef = useRef<number>(0);
  const alertHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { canShowInstall, iosSheetOpen, triggerInstall, closeIosSheet } =
    usePwaInstall();

  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const activeTab = useMatchStore((state) => state.activeTab);
  const setActiveTab = useMatchStore((state) => state.setActiveTab);
  const lastSeq = useMatchStore((state) => state.displayedLastSeq);
  const rawBalls = useMatchStore((state) => state.balls);
  const scorecard = useMatchStore((state) => state.displayedScorecard);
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

  useEffect(() => {
    return () => {
      if (alertHintTimerRef.current) {
        clearTimeout(alertHintTimerRef.current);
      }
    };
  }, []);

  const showAlertHint = (message: string) => {
    setAlertHint(message);
    if (alertHintTimerRef.current) {
      clearTimeout(alertHintTimerRef.current);
    }
    alertHintTimerRef.current = setTimeout(() => {
      setAlertHint(null);
      alertHintTimerRef.current = null;
    }, 4500);
  };

  const dismissAlertHint = () => {
    setAlertHint(null);
    if (alertHintTimerRef.current) {
      clearTimeout(alertHintTimerRef.current);
      alertHintTimerRef.current = null;
    }
  };

  const topHairlineColor = wicketFlash ? "#D91636" : "#F5B700";
  const isHome = activeTab === "HOME";

  const handleToggleAlerts = async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      dismissAlertHint();
      await unsubscribeWicketPush();
      return;
    }
    if (typeof window === "undefined") {
      return;
    }
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches === true ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const isIosSafari = isIosSafariBrowser(navigator.userAgent);
    const hasNotification = "Notification" in window;
    const hasPushManager = "PushManager" in window;
    if (isIosSafari && !isStandalone && (!hasNotification || !hasPushManager)) {
      showAlertHint("Add to Home Screen to enable alerts on iOS");
      return;
    }
    if (!hasNotification) {
      showAlertHint("Notifications are not supported in this browser");
      return;
    }
    let permission = Notification.permission;
    if (permission === "denied") {
      showAlertHint("Notifications are blocked in your browser settings");
      return;
    }
    if (permission === "default") {
      try {
        permission = await Notification.requestPermission();
      } catch {
        showAlertHint("Unable to enable notifications in this browser");
        return;
      }
    }
    if (permission === "denied") {
      showAlertHint("Notifications are blocked in your browser settings");
      return;
    }
    if (permission !== "granted") {
      showAlertHint("Allow notifications in your browser prompt to enable alerts");
      return;
    }
    dismissAlertHint();
    setWicketAlertsEnabled(true);
    await subscribeWicketPush(activeMatchId);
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
    <>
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
            onClick={() => (isHome ? onOpenTour() : setActiveTab("HOME"))}
            aria-label={isHome ? "Open broadcast tour" : "Return to Home"}
            title={isHome ? "Open broadcast tour" : "Return to Home"}
            className="flex shrink-0 items-center rounded-lg transition hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
          >
            <KrikbuzzLogoMark
              badgeSize={28}
              wordmarkSizeClass="text-[17px] lg:text-[20px]"
              showLiveBadge={false}
            />
          </button>

          {!isHome && (
            <div
              className="hidden h-full shrink-0 items-center gap-1 lg:flex"
              role="group"
              aria-label="Primary view"
            >
              <button
                type="button"
                onClick={() => setActiveTab("HOME")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] px-3 text-xs font-semibold text-[#E5E7EB] transition hover:border-white/20 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                <span>Home</span>
              </button>
            </div>
          )}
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

          {!isHome && (
            <>
              <button
                type="button"
                onClick={() => void handleToggleAlerts()}
                aria-pressed={wicketAlertsEnabled}
                aria-label="Wicket Alerts"
                title={
                  wicketAlertsEnabled
                    ? "Wicket alerts active (click to mute)"
                    : "Enable wicket push alerts"
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] lg:h-9 lg:w-9 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                  wicketAlertsEnabled
                    ? "border-[#F5B700]/50 bg-[#F5B700]/14 text-[#F5B700]"
                    : "border-white/[0.08] bg-[#101218] text-[#9CA3AF] hover:border-white/20 hover:text-white"
                }`}
              >
                {wicketAlertsEnabled ? (
                  <Bell className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <BellOff className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={onSimulateOffline}
                disabled={offlineCountdown > 0}
                aria-label="Simulate 5s Offline"
                title="Simulate 5s Offline"
                className={`hidden h-9 shrink-0 items-center justify-center gap-1 rounded-lg border text-xs font-medium transition cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed sm:inline-flex focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                  offlineCountdown > 0
                    ? "border-[#D91636]/55 bg-[#D91636]/18 px-2.5 text-[#FCA5A5]"
                    : "w-9 border-white/[0.08] bg-[#101218] text-[#9CA3AF] hover:border-white/20 hover:text-white"
                }`}
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                {offlineCountdown > 0 && (
                  <span className="font-mono text-[11px] tabular-nums">
                    {offlineCountdown}s
                  </span>
                )}
              </button>
            </>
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
      {alertHint && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-4 right-4 z-50 flex items-center gap-2.5 rounded-lg border border-[#F5B700]/45 bg-[#101218] px-3.5 py-2.5 text-xs font-medium text-[#F4F5F7] shadow-[0_12px_32px_rgba(0,0,0,0.55)] sm:left-auto sm:max-w-sm lg:bottom-5"
        >
          <BellOff
            className="h-4 w-4 shrink-0 text-[#F5B700]"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">{alertHint}</span>
          <button
            type="button"
            onClick={dismissAlertHint}
            aria-label="Dismiss notification hint"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#9CA3AF] transition hover:bg-white/[0.08] hover:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
