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
  { id: "LIVE FEED", label: "Live Feed", Icon: Activity },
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

  const desktopRightTab: ActiveTab =
    activeTab === "LIVE FEED" ? "PREDICT" : activeTab;

  return (
    <div className="min-h-screen w-full bg-[#090C10] text-[#F3F6FA]">
      <PwaRegistrar />
      <TopBar
        onSimulateOffline={simulateOffline}
        audioEnabled={audio.enabled}
        onToggleAudio={() => audio.setEnabled(!audio.enabled)}
      />

      {syncToast && (
        <div
          className="fixed right-4 bottom-20 z-40 flex items-center gap-2 rounded-full border border-[#00E599]/25 bg-[#11161F]/95 px-3.5 py-2 text-xs font-medium text-[#00E599] shadow-lg backdrop-blur-md lg:bottom-5"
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

      <main className="mx-auto w-full max-w-7xl space-y-4 px-3 pt-3 pb-24 sm:px-6 lg:py-5">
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

        <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <LiveMatchStage variant="desktop" isSpeaking={audio.isSpeaking} />
            <LiveFeedPanel speakingSeq={audio.speakingSeq} />
          </div>

          <aside className="sticky top-16 min-w-0 flex flex-col gap-3 lg:col-span-5">
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-[#11161F] p-1"
              role="tablist"
              aria-label="Match tools"
            >
              {DESKTOP_RIGHT_TABS.map(({ id, label, Icon }) => {
                const isActive = desktopRightTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                      isActive
                        ? "bg-white/[0.09] text-[#F3F6FA]"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? "text-[#00E599]" : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {desktopRightTab === "PREDICT" && <PredictLeaderboardPanel />}
            {desktopRightTab === "CHAT" && <FanChatPanel />}
            {desktopRightTab === "ASK AI" && <AskAiPanel />}
          </aside>
        </div>
      </main>

      <nav
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.07] bg-[#0B0F17]/90 backdrop-blur-md lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2 py-2">
          {MOBILE_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                  isActive
                    ? "bg-[#00E599]/12 text-[#00E599]"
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
  );
}
