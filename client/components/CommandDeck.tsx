"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Home,
  Layers,
  ListOrdered,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";
import { AskAiPanel } from "@/components/AskAiPanel";
import { AuthModal } from "@/components/AuthModal";
import { BroadcastScorebug } from "@/components/BroadcastScorebug";
import { FanChatPanel } from "@/components/FanChatPanel";
import {
  FirstTimeOnboarding,
  ONBOARDED_STORAGE_KEY,
} from "@/components/FirstTimeOnboarding";
import { HomeHubView, type LiveDestinationOptions } from "@/components/HomeHubView";
import { LiveFeedPanel } from "@/components/LiveFeedPanel";
import { LiveMatchStage } from "@/components/LiveMatchStage";
import { PredictLeaderboardPanel } from "@/components/PredictLeaderboardPanel";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { ScorecardDrawer, type DrawerTab } from "@/components/ScorecardDrawer";
import {
  INTRO_STORAGE_KEY,
  StadiumIntroSequence,
} from "@/components/StadiumIntroSequence";
import { TopBar } from "@/components/TopBar";
import { WhileYouWereAwayBanner } from "@/components/WhileYouWereAwayBanner";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { useLiveCommentaryAudio } from "@/hooks/useLiveCommentaryAudio";
import { useMatchRealtime } from "@/hooks/useMatchRealtime";
import { pluralize } from "@/lib/formatHelpers";
import { playIntroSting } from "@/lib/introAudio";
import { useMatchStore } from "@/store/useMatchStore";
import type { ActiveTab, PredictionBucket } from "@/types/krikbuzz";

const MOBILE_TABS: readonly {
  id: ActiveTab;
  dockLabel: string;
  Icon: typeof Activity;
}[] = [
  { id: "HOME", dockLabel: "Home", Icon: Home },
  { id: "LIVE FEED", dockLabel: "Live", Icon: Activity },
  { id: "PREDICT", dockLabel: "Predict", Icon: Target },
  { id: "CHAT", dockLabel: "Fans", Icon: MessageSquare },
  { id: "ASK AI", dockLabel: "Ask AI", Icon: Sparkles },
];

const DESKTOP_RIGHT_TABS: readonly {
  id: ActiveTab;
  label: string;
  Icon: typeof Activity;
}[] = [
  { id: "PREDICT", label: "Predict & Board", Icon: Target },
  { id: "CHAT", label: "Fan Chat", Icon: MessageSquare },
  { id: "ASK AI", label: "Ask AI", Icon: Sparkles },
];

export function CommandDeck() {
  const mobileContentRef = useRef<HTMLDivElement | null>(null);
  const tourCancelAudioRef = useRef<(() => void) | null>(null);
  const [mobileScrolled, setMobileScrolled] = useState(false);
  const [feedJumpSignal, setFeedJumpSignal] = useState(0);
  const [bootStage, setBootStage] = useState<"app" | "splash" | "onboarding">("app");
  const [pendingOnboardingAfterSplash, setPendingOnboardingAfterSplash] =
    useState(false);
  const [drawerRequest, setDrawerRequest] = useState<{
    readonly tab: DrawerTab;
    readonly seq: number;
  } | null>(null);
  const [desktopLiveSubView, setDesktopLiveSubView] = useState<
    "LIVE" | DrawerTab
  >("LIVE");
  const [pendingBucket, setPendingBucket] = useState<{
    readonly bucket: PredictionBucket;
    readonly seq: number;
  } | null>(null);
  const [chatFocusSignal, setChatFocusSignal] = useState(0);
  const [askPromptRequest, setAskPromptRequest] = useState<{
    readonly prompt: string;
    readonly seq: number;
  } | null>(null);
  const [isDesktop, setIsDesktop] = useState(true);
  const [introState, setIntroState] = useState<{
    readonly id: number;
    readonly playAudio: boolean;
  } | null>(null);

  const audio = useLiveCommentaryAudio();
  const view = useActiveMatchView();
  const realtimeListeners = useMemo(
    () => ({
      onLiveBall: audio.notifyBall,
      onCommentaryPatch: audio.notifyCommentaryPatch,
      onMatchReset: audio.reset,
    }),
    [audio.notifyBall, audio.notifyCommentaryPatch, audio.reset],
  );
  const { simulateOffline } = useMatchRealtime(realtimeListeners);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    queueMicrotask(() => setIsDesktop(mq.matches));
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setMobileScrolled(window.scrollY > 120);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("welcome") === "1" || params.get("tour") === "1") {
      queueMicrotask(() => {
        setBootStage("onboarding");
      });
      return;
    }

    const isWebdriver = Boolean(navigator.webdriver);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (isWebdriver || reduced) {
      delete document.documentElement.dataset.introActive;
      delete document.documentElement.dataset.onboardingActive;
      return;
    }

    let onboarded = false;
    let splashSeen = false;
    try {
      onboarded = window.localStorage.getItem(ONBOARDED_STORAGE_KEY) === "1";
      splashSeen = window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1";
    } catch {
      onboarded = true;
      splashSeen = true;
    }

    const active = document.documentElement.dataset.introActive === "1";
    if (!onboarded) {
      queueMicrotask(() => {
        if (active || !splashSeen) {
          setPendingOnboardingAfterSplash(true);
          setBootStage("splash");
          setIntroState({ id: 1, playAudio: false });
        } else {
          setBootStage("onboarding");
        }
      });
      return;
    }

    if (active || !splashSeen) {
      queueMicrotask(() => {
        setBootStage("splash");
        setIntroState({ id: 1, playAudio: false });
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      tourCancelAudioRef.current?.();
      tourCancelAudioRef.current = null;
    };
  }, []);

  const activeTab = useMatchStore((state) => state.activeTab);
  const setActiveTab = useMatchStore((state) => state.setActiveTab);
  const selectMatch = useMatchStore((state) => state.selectMatch);
  const syncToast = useMatchStore((state) => state.syncToast);
  const dismissSyncToast = useMatchStore((state) => state.dismissSyncToast);
  const unreadChatCount = useMatchStore((state) => state.unreadChatCount);

  const handleOpenTour = () => {
    tourCancelAudioRef.current?.();
    tourCancelAudioRef.current = playIntroSting();
    setIntroState(null);
    setPendingOnboardingAfterSplash(false);
    document.documentElement.dataset.onboardingActive = "1";
    delete document.documentElement.dataset.introActive;
    setBootStage("onboarding");
  };

  const handleSplashComplete = () => {
    if (pendingOnboardingAfterSplash) {
      setPendingOnboardingAfterSplash(false);
      document.documentElement.dataset.onboardingActive = "1";
      delete document.documentElement.dataset.introActive;
      setBootStage("onboarding");
      setIntroState(null);
      return;
    }
    delete document.documentElement.dataset.introActive;
    delete document.documentElement.dataset.onboardingActive;
    setIntroState(null);
    setBootStage("app");
  };

  const handleOnboardingFinishToHome = () => {
    tourCancelAudioRef.current?.();
    tourCancelAudioRef.current = null;
    delete document.documentElement.dataset.introActive;
    delete document.documentElement.dataset.onboardingActive;
    setActiveTab("HOME");
    setBootStage("app");
  };

  const openLiveDestination = (options?: LiveDestinationOptions) => {
    let targetTab: ActiveTab = "LIVE FEED";
    if (options?.tab === "predict") {
      targetTab = "PREDICT";
    } else if (options?.tab === "chat") {
      targetTab = "CHAT";
    } else if (options?.tab === "ask") {
      targetTab = "ASK AI";
    }

    selectMatch("demo", targetTab);

    if (options?.drawerTab) {
      const map: Record<
        NonNullable<LiveDestinationOptions["drawerTab"]>,
        DrawerTab
      > = {
        scorecard: "SCORECARD",
        graphs: "GRAPHS",
        overs: "OVERS",
        squads: "SQUADS",
      };
      const mapped = map[options.drawerTab];
      setDesktopLiveSubView(mapped);
      setDrawerRequest((prev) => ({
        tab: mapped,
        seq: (prev?.seq ?? 0) + 1,
      }));
    } else {
      setDesktopLiveSubView("LIVE");
    }

    if (options?.preselectBucket) {
      const bucket = options.preselectBucket;
      setPendingBucket((prev) => ({
        bucket,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }

    if (options?.focusChat) {
      setChatFocusSignal((prev) => prev + 1);
    }

    if (options?.askPrompt) {
      const prompt = options.askPrompt;
      setAskPromptRequest((prev) => ({
        prompt,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const desktopRightTab: ActiveTab =
    activeTab === "LIVE FEED" || activeTab === "HOME" ? "PREDICT" : activeTab;

  const desktopTabIndex = Math.max(
    0,
    DESKTOP_RIGHT_TABS.findIndex((tab) => tab.id === desktopRightTab),
  );

  const handleMobileTabSelect = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab !== "LIVE FEED" && tab !== "HOME" && mobileContentRef.current) {
      mobileContentRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  const compactTeam = view.scorecard?.battingTeam ?? view.teamA;
  const compactRuns = view.scorecard?.runs ?? 0;
  const compactWickets = view.scorecard?.wickets ?? 0;
  const compactOvers = view.scorecard?.overs ?? "0.0";

  const handleJumpToLatest = () => {
    setActiveTab("LIVE FEED");
    setFeedJumpSignal((prev) => prev + 1);
  };

  return (
    <div className="studio-canvas min-h-screen w-full overflow-x-clip text-[#F4F5F7] lg:h-dvh lg:overflow-hidden">
      <div className="studio-grain fixed inset-0 z-0" aria-hidden="true" />
      <div
        className={`relative z-10 flex min-h-screen w-full flex-col lg:h-dvh lg:min-h-0 ${
          bootStage === "app" ? "" : "hidden"
        }`}
      >
        <PwaRegistrar />
        <TopBar
          onSimulateOffline={simulateOffline}
          onOpenTour={handleOpenTour}
          audioEnabled={audio.enabled}
          audioSpeaking={audio.isSpeaking}
          audioLevels={audio.audioLevels}
          onToggleAudio={() => audio.setEnabled(!audio.enabled)}
        />

        {mobileScrolled && activeTab === "LIVE FEED" && (
          <div className="fixed top-[calc(env(safe-area-inset-top)+50px)] right-0 left-0 z-20 flex h-10 items-center justify-between border-b border-white/[0.1] bg-[#101218]/95 px-3 backdrop-blur-md lg:hidden">
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="font-display text-sm font-bold tracking-tight text-[#F4F5F7]">
                {compactTeam} {compactRuns}/{compactWickets}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-[#9CA3AF]">{compactOvers} ov</span>
            </div>
            <span className="truncate font-mono text-[10px] font-semibold tracking-wider uppercase text-[#F5B700]">
              {view.primaryStatusLabel}
            </span>
          </div>
        )}

        {syncToast && (
          <div
            className="toast-pop fixed right-4 bottom-20 z-40 flex items-center gap-2 rounded-full border border-[#F5B700]/35 bg-[#101218]/95 px-3.5 py-2 text-xs font-medium text-[#F5B700] shadow-lg backdrop-blur-md lg:bottom-5"
            role="status"
            aria-live="polite"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>{syncToast}</span>
            <button
              type="button"
              onClick={dismissSyncToast}
              aria-label="Dismiss notification"
              className="text-[#9CA3AF] transition hover:text-[#F4F5F7] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === "HOME" ? (
          <main className="flex w-full flex-1 flex-col bg-[#07080B] lg:min-h-0 lg:overflow-hidden">
            <HomeHubView onNavigate={openLiveDestination} />
          </main>
        ) : (
          <main
            className="flex w-full flex-1 flex-col bg-[#07080B] pb-[calc(env(safe-area-inset-bottom)+58px)] lg:min-h-0 lg:overflow-hidden lg:pb-0"
          >
            <BroadcastScorebug
              drawerRequest={drawerRequest}
              compactMobile={activeTab !== "LIVE FEED"}
            />
            <WhileYouWereAwayBanner onJumpToLatest={handleJumpToLatest} />

            <div ref={mobileContentRef} className="scroll-mt-14 lg:hidden">
              {activeTab === "LIVE FEED" && (
                <>
                  <LiveMatchStage variant="mobile" isSpeaking={audio.isSpeaking} />
                  <LiveFeedPanel
                    speakingSeq={audio.speakingSeq}
                    showSummaries={false}
                    jumpSignal={feedJumpSignal}
                  />
                </>
              )}
              {activeTab === "PREDICT" && (
                <PredictLeaderboardPanel preselectBucket={pendingBucket} />
              )}
              {activeTab === "CHAT" && (
                <FanChatPanel focusSignal={isDesktop ? 0 : chatFocusSignal} />
              )}
              {activeTab === "ASK AI" && (
                <AskAiPanel promptRequest={isDesktop ? null : askPromptRequest} />
              )}
            </div>

            <div className="mx-auto hidden w-full max-w-[1380px] gap-4 px-4 py-3 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-12">
              <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D1017] lg:col-span-8">
                <div
                  className="relative shrink-0 border-b border-white/[0.08]"
                  aria-hidden={desktopLiveSubView !== "LIVE"}
                >
                  <LiveMatchStage variant="desktop" isSpeaking={audio.isSpeaking} />
                  {desktopLiveSubView === "LIVE" && (
                    <div
                      className="absolute top-2.5 left-2.5 z-20 hidden items-center gap-0.5 rounded-xl border border-white/[0.12] bg-[#07080B]/72 p-1 backdrop-blur-md lg:inline-flex"
                      role="group"
                      aria-label="Match details"
                    >
                      {(
                        [
                          { id: "SCORECARD", label: "Scorecard", Icon: ListOrdered },
                          { id: "GRAPHS", label: "Graphs", Icon: BarChart3 },
                          { id: "OVERS", label: "Overs", Icon: Layers },
                          { id: "SQUADS", label: "Squads", Icon: Users },
                        ] as const
                      ).map(({ id, label, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setDesktopLiveSubView(id)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#E5E7EB] transition hover:bg-white/[0.1] hover:text-[#F5B700] cursor-pointer"
                        >
                          <Icon className="h-3 w-3 shrink-0" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div
                  className="flex min-h-0 flex-1 flex-col"
                  aria-hidden={desktopLiveSubView !== "LIVE"}
                >
                  <LiveFeedPanel
                    speakingSeq={audio.speakingSeq}
                    showSummaries={false}
                    compactDesktop
                    jumpSignal={feedJumpSignal}
                  />
                </div>

                {desktopLiveSubView !== "LIVE" && (
                  <div
                    role="dialog"
                    aria-label={`${desktopLiveSubView.toLowerCase()} panel`}
                    className="slim-scroll absolute inset-0 z-20 flex flex-col overflow-y-auto bg-[#07080B]/78 p-5 backdrop-blur-xl"
                  >
                    <div className="mb-4 flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.1] pb-3">
                      <div
                        className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-[#101218]/90 p-1"
                        role="tablist"
                        aria-label="Match details"
                      >
                        {(
                          [
                            { id: "SCORECARD", label: "Scorecard", Icon: ListOrdered },
                            { id: "GRAPHS", label: "Graphs", Icon: BarChart3 },
                            { id: "OVERS", label: "Overs", Icon: Layers },
                            { id: "SQUADS", label: "Squads", Icon: Users },
                          ] as const
                        ).map(({ id, label, Icon }) => {
                          const active = desktopLiveSubView === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setDesktopLiveSubView(id)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? "bg-[#F5B700] text-[#07080B]"
                                  : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setDesktopLiveSubView("LIVE")}
                        aria-label="Back to Live Stadium"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101218]/90 px-3 text-xs font-semibold text-[#F4F5F7] transition hover:border-white/25 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Live Stadium</span>
                      </button>
                    </div>

                    <div className="min-h-0 flex-1">
                      <ScorecardDrawer
                        open
                        preferredTab={desktopLiveSubView}
                        hideTabBar
                      />
                    </div>
                  </div>
                )}
              </div>

              <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101218] lg:col-span-4">
                  <div
                    className="relative grid h-[44px] shrink-0 grid-cols-3 border-b border-white/[0.08] bg-[#0B0D12]"
                    role="tablist"
                    aria-label="Match tools"
                  >
                    <span
                      className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-1/3 bg-[#F5B700] shadow-[0_0_10px_rgba(245,183,0,0.45)] transition-transform duration-200 ease-out"
                      style={{
                        transform: `translateX(${desktopTabIndex * 100}%)`,
                      }}
                      aria-hidden="true"
                    />
                    {DESKTOP_RIGHT_TABS.map(({ id, label, Icon }) => {
                      const isActive = desktopRightTab === id;
                      const showUnread =
                        id === "CHAT" && !isActive && unreadChatCount > 0;
                      const unreadLabel =
                        unreadChatCount > 99 ? "+99" : `+${unreadChatCount}`;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={
                            showUnread
                              ? `Fan Chat, ${pluralize(unreadChatCount, "unread message")}`
                              : undefined
                          }
                          onClick={() => setActiveTab(id)}
                          className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap border-r border-white/[0.06] last:border-r-0 px-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                            isActive
                              ? "bg-[#171B24] text-[#F5B700]"
                              : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                              isActive ? "text-[#F5B700]" : "text-[#9CA3AF]"
                            }`}
                          />
                          <span className="truncate">{label}</span>
                          {showUnread && (
                            <span
                              key={unreadChatCount}
                              className="ball-pop-in inline-flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#D91636] px-1.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white shadow-[0_0_8px_rgba(217,22,54,0.45)]"
                            >
                              {unreadLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="min-h-0 flex-1 overflow-hidden">
                    {desktopRightTab === "PREDICT" && (
                      <PredictLeaderboardPanel preselectBucket={pendingBucket} />
                    )}
                    {desktopRightTab === "CHAT" && (
                      <FanChatPanel focusSignal={isDesktop ? chatFocusSignal : 0} />
                    )}
                    {desktopRightTab === "ASK AI" && (
                      <AskAiPanel promptRequest={isDesktop ? askPromptRequest : null} />
                    )}
                  </div>
                </aside>
              </div>
          </main>
        )}

        {activeTab !== "HOME" && (
          <nav
            className="fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.08] bg-[#101218]/96 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
            aria-label="Primary navigation"
          >
            <div className="mx-auto grid h-[58px] max-w-md grid-cols-5">
              {MOBILE_TABS.map(({ id, dockLabel, Icon }) => {
                const isActive = activeTab === id;
                const showUnread =
                  id === "CHAT" && !isActive && unreadChatCount > 0;
                const unreadLabel =
                  unreadChatCount > 99 ? "+99" : `+${unreadChatCount}`;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleMobileTabSelect(id)}
                    aria-label={
                      id === "CHAT"
                        ? showUnread
                          ? `Fan Chat, ${pluralize(unreadChatCount, "unread message")}`
                          : "Fan Chat"
                        : dockLabel
                    }
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10.5px] tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                      isActive
                        ? "font-semibold text-[#F5B700]"
                        : "font-medium text-[#9CA3AF] hover:text-[#F4F5F7]"
                    }`}
                  >
                    {isActive && (
                      <span
                        className="pointer-events-none absolute top-0 right-2 left-2 h-[2px] bg-[#F5B700] shadow-[0_0_10px_rgba(245,183,0,0.55)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative inline-flex items-center justify-center">
                      <Icon className="h-4 w-4" />
                      {showUnread && (
                        <span
                          key={unreadChatCount}
                          className="ball-pop-in absolute -top-2 -right-3.5 inline-flex h-[16px] min-w-[18px] items-center justify-center rounded-full bg-[#D91636] px-1 font-mono text-[9.5px] font-bold leading-none tabular-nums text-white ring-2 ring-[#101218]"
                        >
                          {unreadLabel}
                        </span>
                      )}
                    </span>
                    <span>{dockLabel}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        <AuthModal />
      </div>
      <FirstTimeOnboarding
        open={bootStage === "onboarding"}
        onFinishToHome={handleOnboardingFinishToHome}
      />
      {bootStage === "splash" && introState && (
        <StadiumIntroSequence
          key={introState.id}
          playAudio={introState.playAudio}
          exitToOnboarding={pendingOnboardingAfterSplash}
          onComplete={handleSplashComplete}
        />
      )}
    </div>
  );
}
