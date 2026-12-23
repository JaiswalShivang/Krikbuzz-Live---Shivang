"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { AskAiPanel } from "@/components/AskAiPanel";
import { AuthModal } from "@/components/AuthModal";
import { BroadcastScorebug } from "@/components/BroadcastScorebug";
import { FanChatPanel } from "@/components/FanChatPanel";
import { HighlightsPulseCard } from "@/components/HighlightsPulseCard";
import { LiveFeedPanel } from "@/components/LiveFeedPanel";
import { LiveMatchStage } from "@/components/LiveMatchStage";
import { PredictLeaderboardPanel } from "@/components/PredictLeaderboardPanel";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { TopBar } from "@/components/TopBar";
import { WhileYouWereAwayBanner } from "@/components/WhileYouWereAwayBanner";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { useLiveCommentaryAudio } from "@/hooks/useLiveCommentaryAudio";
import { useMatchRealtime } from "@/hooks/useMatchRealtime";
import { useMatchStore } from "@/store/useMatchStore";
import type { ActiveTab } from "@/types/krikbuzz";

const MOBILE_TABS: readonly {
  id: ActiveTab;
  dockLabel: string;
  Icon: typeof Activity;
}[] = [
  { id: "LIVE FEED", dockLabel: "Live", Icon: Activity },
  { id: "PREDICT", dockLabel: "Predict", Icon: Target },
  { id: "CHAT", dockLabel: "Fan Chat", Icon: MessageSquare },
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
  const [mobileScrolled, setMobileScrolled] = useState(false);
  const [feedJumpSignal, setFeedJumpSignal] = useState(0);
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
    const onScroll = () => {
      setMobileScrolled(window.scrollY > 120);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeTab = useMatchStore((state) => state.activeTab);
  const setActiveTab = useMatchStore((state) => state.setActiveTab);
  const syncToast = useMatchStore((state) => state.syncToast);
  const dismissSyncToast = useMatchStore((state) => state.dismissSyncToast);
  const chatCount = useMatchStore((state) => state.chat.length);

  const desktopRightTab: ActiveTab =
    activeTab === "LIVE FEED" ? "PREDICT" : activeTab;

  const desktopTabIndex = Math.max(
    0,
    DESKTOP_RIGHT_TABS.findIndex((tab) => tab.id === desktopRightTab),
  );

  const handleMobileTabSelect = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab !== "LIVE FEED" && mobileContentRef.current) {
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
  const compactChase =
    view.scorecard?.currentInnings === 2 &&
    view.scorecard.requiredRuns !== null &&
    view.scorecard.ballsRemaining > 0
      ? `Need ${view.scorecard.requiredRuns} off ${view.scorecard.ballsRemaining}`
      : view.primaryStatusLabel;

  const handleJumpToLatest = () => {
    setActiveTab("LIVE FEED");
    setFeedJumpSignal((prev) => prev + 1);
  };

  return (
    <div className="studio-canvas min-h-screen w-full overflow-x-hidden text-[#F3F6FA] lg:h-dvh lg:overflow-hidden">
      <div className="studio-grain fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10 flex min-h-screen w-full flex-col lg:h-dvh lg:min-h-0">
        <PwaRegistrar />
        <TopBar
          onSimulateOffline={simulateOffline}
          audioEnabled={audio.enabled}
          audioSpeaking={audio.isSpeaking}
          audioLevels={audio.audioLevels}
          onToggleAudio={() => audio.setEnabled(!audio.enabled)}
        />

        {mobileScrolled && activeTab === "LIVE FEED" && (
          <div className="fixed top-[calc(env(safe-area-inset-top)+50px)] right-0 left-0 z-20 flex h-10 items-center justify-between border-b border-white/[0.1] bg-[#0B0E14]/95 px-3 backdrop-blur-md lg:hidden">
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="font-display text-sm font-bold tracking-tight text-white">
                {compactTeam} {compactRuns}/{compactWickets}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-zinc-300">{compactOvers} ov</span>
            </div>
            <span className="truncate font-mono text-[10px] font-semibold tracking-wider uppercase text-[#F5B800]">
              {view.primaryStatusLabel}
            </span>
          </div>
        )}

        {syncToast && (
          <div
            className="toast-pop fixed right-4 bottom-20 z-40 flex items-center gap-2 rounded-full border border-[#00E599]/25 bg-[#0B0E14]/95 px-3.5 py-2 text-xs font-medium text-[#00E599] shadow-lg backdrop-blur-md lg:bottom-5"
            role="status"
            aria-live="polite"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>{syncToast}</span>
            <button
              type="button"
              onClick={dismissSyncToast}
              aria-label="Dismiss notification"
              className="text-zinc-400 transition hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main
          className={`flex w-full flex-1 flex-col bg-[#060709] lg:min-h-0 lg:overflow-hidden lg:pb-0 ${
            activeTab === "LIVE FEED"
              ? "pb-[calc(env(safe-area-inset-bottom)+56px)]"
              : "pb-[calc(env(safe-area-inset-bottom)+94px)]"
          }`}
        >
          <BroadcastScorebug />
          <WhileYouWereAwayBanner onJumpToLatest={handleJumpToLatest} />

          <div ref={mobileContentRef} className="scroll-mt-14 lg:hidden">
            {activeTab === "LIVE FEED" && (
              <>
                <LiveMatchStage variant="mobile" isSpeaking={audio.isSpeaking} />
                <HighlightsPulseCard />
                <LiveFeedPanel
                  speakingSeq={audio.speakingSeq}
                  showSummaries={false}
                  jumpSignal={feedJumpSignal}
                />
              </>
            )}
            {activeTab === "PREDICT" && <PredictLeaderboardPanel />}
            {activeTab === "CHAT" && <FanChatPanel />}
            {activeTab === "ASK AI" && <AskAiPanel />}
          </div>

          <div className="hidden w-full lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-12">
            <div className="flex min-h-0 min-w-0 flex-col border-r border-white/[0.08] lg:col-span-8">
              <div className="shrink-0">
                <LiveMatchStage variant="desktop" isSpeaking={audio.isSpeaking} />
              </div>
              <HighlightsPulseCard />
              <LiveFeedPanel
                speakingSeq={audio.speakingSeq}
                showSummaries={false}
                compactDesktop
                jumpSignal={feedJumpSignal}
              />
            </div>

            <aside className="flex min-h-0 min-w-0 flex-col bg-[#0B0E14] lg:col-span-4">
              <div
                className="relative grid h-[44px] shrink-0 grid-cols-3 border-b border-white/[0.08] bg-[#060709]"
                role="tablist"
                aria-label="Match tools"
              >
                <span
                  className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-1/3 bg-white transition-transform duration-200 ease-out"
                  style={{
                    transform: `translateX(${desktopTabIndex * 100}%)`,
                  }}
                  aria-hidden="true"
                />
                {DESKTOP_RIGHT_TABS.map(({ id, label, Icon }) => {
                  const isActive = desktopRightTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(id)}
                      className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap border-r border-white/[0.06] last:border-r-0 px-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                        isActive
                          ? "bg-white/[0.04] text-[#F3F6FA]"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                          isActive ? "text-white" : "text-zinc-400"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                      {id === "CHAT" && chatCount > 0 && (
                        <span className="font-mono text-[10px] font-bold tabular-nums text-zinc-300">
                          {chatCount > 99 ? "99+" : chatCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                {desktopRightTab === "PREDICT" && <PredictLeaderboardPanel />}
                {desktopRightTab === "CHAT" && <FanChatPanel />}
                {desktopRightTab === "ASK AI" && <AskAiPanel />}
              </div>
            </aside>
          </div>
        </main>

        {activeTab !== "LIVE FEED" && (
          <button
            type="button"
            onClick={handleJumpToLatest}
            aria-label={`Live score ${compactTeam} ${compactRuns}/${compactWickets}, jump to Live tab`}
            className="fixed right-0 bottom-[calc(env(safe-area-inset-bottom)+56px)] left-0 z-30 flex h-[34px] w-full items-center justify-between gap-2 border-t border-white/[0.1] bg-[#0B0E14]/95 px-3 text-left backdrop-blur-md cursor-pointer lg:hidden"
          >
            <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] font-bold tabular-nums text-white">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00E599] animate-pulse" />
              <span>LIVE</span>
              <span className="text-white/25">·</span>
              <span>
                {compactTeam} {compactRuns}/{compactWickets} ({compactOvers} ov)
              </span>
            </span>
            <span className="shrink-0 truncate font-mono text-[10px] font-semibold uppercase text-[#F5B800]">
              {compactChase}
            </span>
          </button>
        )}

        <nav
          className="fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.08] bg-[#060709]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
          aria-label="Primary navigation"
        >
          <div className="mx-auto grid h-[56px] max-w-md grid-cols-4">
            {MOBILE_TABS.map(({ id, dockLabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleMobileTabSelect(id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10.5px] tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                    isActive
                      ? "border-t-2 border-t-white font-semibold text-white"
                      : "border-t-2 border-t-transparent font-medium text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{dockLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <AuthModal />
      </div>
    </div>
  );
}
