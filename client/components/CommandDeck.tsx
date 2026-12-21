"use client";

import { useMemo } from "react";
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
import { useLiveCommentaryAudio } from "@/hooks/useLiveCommentaryAudio";
import { useMatchRealtime } from "@/hooks/useMatchRealtime";
import { useMatchStore } from "@/store/useMatchStore";
import type { ActiveTab } from "@/types/krikbuzz";

const MOBILE_TABS: readonly {
  id: ActiveTab;
  label: string;
  Icon: typeof Activity;
}[] = [
  { id: "LIVE FEED", label: "Live", Icon: Activity },
  { id: "PREDICT", label: "Predict", Icon: Target },
  { id: "CHAT", label: "Chat", Icon: MessageSquare },
  { id: "ASK AI", label: "Ask AI", Icon: Sparkles },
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
  const audio = useLiveCommentaryAudio();
  const realtimeListeners = useMemo(
    () => ({
      onLiveBall: audio.notifyBall,
      onCommentaryPatch: audio.notifyCommentaryPatch,
      onMatchReset: audio.reset,
    }),
    [audio.notifyBall, audio.notifyCommentaryPatch, audio.reset],
  );
  const { simulateOffline } = useMatchRealtime(realtimeListeners);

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
  const mobileTabIndex = Math.max(
    0,
    MOBILE_TABS.findIndex((tab) => tab.id === activeTab),
  );

  return (
    <div className="studio-canvas min-h-screen w-full overflow-x-hidden text-[#F3F6FA]">
      <div className="studio-grain fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10">
        <PwaRegistrar />
        <TopBar
          onSimulateOffline={simulateOffline}
          audioEnabled={audio.enabled}
          audioSpeaking={audio.isSpeaking}
          onToggleAudio={() => audio.setEnabled(!audio.enabled)}
        />

        {syncToast && (
          <div
            className="toast-pop fixed right-4 bottom-20 z-40 flex items-center gap-2 rounded-full border border-[#00E599]/25 bg-[#111722]/95 px-3.5 py-2 text-xs font-medium text-[#00E599] shadow-lg backdrop-blur-md lg:bottom-5"
            role="status"
            aria-live="polite"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>{syncToast}</span>
            <button
              type="button"
              onClick={dismissSyncToast}
              aria-label="Dismiss notification"
              className="text-slate-400 transition hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] space-y-3 px-3 pt-3 pb-24 sm:px-5 lg:space-y-4 lg:py-3">
          <BroadcastScorebug />

          <div className="space-y-3 lg:hidden">
            <LiveMatchStage variant="mobile" isSpeaking={audio.isSpeaking} />
            {activeTab === "LIVE FEED" && (
              <LiveFeedPanel speakingSeq={audio.speakingSeq} />
            )}
            {activeTab === "PREDICT" && <PredictLeaderboardPanel />}
            {activeTab === "CHAT" && <FanChatPanel />}
            {activeTab === "ASK AI" && <AskAiPanel />}
          </div>

          <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
              <LiveMatchStage variant="desktop" isSpeaking={audio.isSpeaking} />
              <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
                <div className="min-w-0 xl:col-span-5">
                  <HighlightsPulseCard />
                </div>
                <div className="min-w-0 xl:col-span-7">
                  <LiveFeedPanel
                    speakingSeq={audio.speakingSeq}
                    showSummaries={false}
                    compactDesktop
                  />
                </div>
              </div>
            </div>

            <aside className="sticky top-[68px] flex min-w-0 flex-col gap-3 lg:col-span-4 lg:h-[672px]">
              <div
                className="relative grid shrink-0 grid-cols-3 rounded-xl border border-white/[0.08] bg-[#111722] p-1"
                role="tablist"
                aria-label="Match tools"
              >
                <span
                  className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-white/[0.09] shadow-sm transition-transform duration-200 ease-out"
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
                      className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                        isActive
                          ? "text-[#F3F6FA]"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                          isActive ? "text-[#00E599]" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                      {id === "CHAT" && chatCount > 0 && (
                        <span className="rounded-full bg-[#00E599]/18 px-1.5 font-mono text-[10px] font-bold tabular-nums text-[#00E599]">
                          {chatCount > 99 ? "99+" : chatCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="min-h-0 flex-1">
                {desktopRightTab === "PREDICT" && <PredictLeaderboardPanel />}
                {desktopRightTab === "CHAT" && <FanChatPanel />}
                {desktopRightTab === "ASK AI" && <AskAiPanel />}
              </div>
            </aside>
          </div>
        </main>

        <nav
          className="fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.08] bg-[#0B0F17]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
          aria-label="Primary navigation"
        >
          <div className="relative mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
            <span
              className="pointer-events-none absolute top-1.5 bottom-1.5 left-2 w-[calc((100%-16px)/4)] rounded-xl bg-[#00E599]/14 transition-transform duration-200 ease-out"
              style={{
                transform: `translateX(${mobileTabIndex * 100}%)`,
              }}
              aria-hidden="true"
            />
            {MOBILE_TABS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative z-10 flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition-colors cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                    isActive
                      ? "text-[#00E599]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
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
