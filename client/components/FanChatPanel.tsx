"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Send, ShieldAlert, Timer } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { getTeamMeta } from "@/lib/teamMeta";
import { useMatchStore } from "@/store/useMatchStore";

const AVATAR_TONES = [
  "bg-[#F5B700]/16 text-[#F5B700]",
  "bg-[#22D3EE]/16 text-[#22D3EE]",
  "bg-[#A78BFA]/16 text-[#C4B5FD]",
  "bg-[#D91636]/20 text-[#FCA5A5]",
  "bg-white/10 text-[#F4F5F7]",
] as const;

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]!;
}

const POLL_STORAGE_KEY = "krikbuzz_fan_poll_v1";

interface FanChatPanelProps {
  readonly focusSignal?: number;
}

export function FanChatPanel({ focusSignal = 0 }: FanChatPanelProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  const [genericError, setGenericError] = useState<string | null>(null);
  const [pollVote, setPollVote] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const chat = useMatchStore((state) => state.chat);
  const user = useMatchStore((state) => state.user);
  const token = useMatchStore((state) => state.token);
  const teamA = useMatchStore((state) => state.teamA);
  const teamB = useMatchStore((state) => state.teamB);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const clearAuth = useMatchStore((state) => state.clearAuth);
  const addChatMessage = useMatchStore((state) => state.addChatMessage);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`${POLL_STORAGE_KEY}:${activeMatchId}`);
      queueMicrotask(() => setPollVote(saved));
    } catch {
      queueMicrotask(() => setPollVote(null));
    }
  }, [activeMatchId]);

  const handlePollVote = (team: string) => {
    setPollVote(team);
    try {
      window.localStorage.setItem(`${POLL_STORAGE_KEY}:${activeMatchId}`, team);
    } catch {
      return;
    }
  };

  const pctA = pollVote === teamA ? 64 : pollVote === teamB ? 52 : 58;
  const pctB = 100 - pctA;
  const metaA = getTeamMeta(teamA);
  const metaB = getTeamMeta(teamB);

  useEffect(() => {
    if (focusSignal <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, [focusSignal]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.length]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setRateLimitSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitSeconds]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !token) {
      openAuthModal("Sign in to join the live fan chat");
      return;
    }

    const trimmed = draft.trim();
    if (!trimmed || sending || rateLimitSeconds > 0) {
      return;
    }

    setSending(true);
    setModerationError(null);
    setGenericError(null);
    setDraft("");

    try {
      const clientMsgId = crypto.randomUUID();
      const response = await apiClient.sendChatMessage(
        activeMatchId,
        trimmed,
        token,
        clientMsgId,
      );
      addChatMessage(response.message);
    } catch (err) {
      setDraft(trimmed);
      if (err instanceof ApiError) {
        if (err.status === 401) {
          clearAuth();
          openAuthModal("Session expired. Sign in again to continue.");
        } else if (err.status === 429) {
          setRateLimitSeconds(10);
        } else if (err.status === 422) {
          setModerationError(err.message);
        } else {
          setGenericError(err.message);
        }
      } else {
        setGenericError("Unable to send message right now");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[min(520px,calc(100dvh-250px))] min-h-[320px] flex-col overflow-hidden bg-[#101218] lg:h-full lg:min-h-0 lg:max-h-none">
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F4F5F7]">
          Fan Chat
        </h3>
        <span className="font-mono text-[10.5px] tabular-nums text-[#9CA3AF]">
          {chat.length === 0 ? "Open room" : `${chat.length} msg`}
        </span>
      </div>

      <div className="shrink-0 border-b border-white/[0.06] bg-[#0B0D12] px-4 py-2.5">
        <div className="mb-2 flex items-center justify-between gap-2 text-[10.5px]">
          <div className="min-w-0">
            <span className="mr-1.5 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider uppercase text-[#9CA3AF]">
              Fan Poll
            </span>
            <span className="font-medium text-[#F4F5F7]">Who wins?</span>
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { code: teamA, pct: pctA, dotColor: metaA.barColor },
              { code: teamB, pct: pctB, dotColor: metaB.barColor },
            ].map(({ code, pct, dotColor }) => {
              const selected = pollVote === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handlePollVote(code)}
                  className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-bold transition cursor-pointer ${
                    selected
                      ? "border-[#F5B700] bg-[#F5B700] text-[#07080B]"
                      : "border-white/[0.12] bg-[#171B24] text-[#E5E7EB] hover:border-white/25"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: selected ? "#07080B" : dotColor }}
                    aria-hidden="true"
                  />
                  <span>
                    {code} {pct}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full transition-[width] duration-300"
            style={{ width: `${pctA}%`, backgroundColor: metaA.barColor }}
          />
          <div
            className="h-full flex-1"
            style={{ backgroundColor: metaB.barColor }}
          />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-5 bg-gradient-to-b from-[#101218] to-transparent"
          aria-hidden="true"
        />
        <div className="slim-scroll h-full space-y-2.5 overflow-y-auto px-4 py-3.5">
          {chat.length === 0 ? (
            <div className="flex h-full items-center justify-center px-2">
              <div className="w-full rounded-xl border border-white/[0.07] bg-[#0B0E14] px-4 py-7 text-center">
                <span className="mx-auto mb-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#171B24] text-[#F5B700]">
                  <Send className="h-4 w-4" />
                </span>
                <p className="text-sm font-medium text-[#F4F5F7]">
                  No messages yet
                </p>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  Say hello and react live with fellow fans.
                </p>
              </div>
            </div>
          ) : (
            chat.map((msg) => {
              const isSelf = user?.id === msg.userId;
              const isAdmin =
                (isSelf && user?.role === "ADMIN") ||
                msg.userName.toLowerCase().includes("admin");
              const initial = msg.userName.trim().charAt(0).toUpperCase() || "F";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 rounded-lg px-3 py-2.5 transition-colors ${
                    isSelf
                      ? "border border-[#F5B700]/35 bg-[#F5B700]/[0.09]"
                      : "border border-white/[0.06] bg-[#171B24]"
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${getAvatarTone(msg.userId || msg.userName)}`}
                    aria-hidden="true"
                  >
                    {initial}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`truncate text-xs font-semibold ${
                            isSelf ? "text-[#F5B700]" : "text-[#F4F5F7]"
                          }`}
                        >
                          {msg.userName}
                        </span>
                        {isAdmin && (
                          <span className="shrink-0 rounded bg-[#F59E0B]/16 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-[#FBBF24]">
                            Admin
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#9AA7B8]">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="break-words text-[13px] leading-snug text-[#F5F7FA]">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>
      </div>

      {rateLimitSeconds > 0 && (
        <div
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/14 px-3 py-2 text-xs text-[#FDE68A]"
          role="alert"
        >
          <Timer className="h-3.5 w-3.5 shrink-0" />
          <span>
            Slow down a bit — try again in{" "}
            <span className="font-mono tabular-nums">{rateLimitSeconds}s</span>.
          </span>
        </div>
      )}

      {moderationError && (
        <div
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg border border-[#D91636]/50 bg-[#D91636]/18 px-3 py-2 text-xs text-[#FCA5A5]"
          role="alert"
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{moderationError}</span>
        </div>
      )}

      {genericError && (
        <div
          className="mx-3.5 mb-2 rounded-lg border border-[#D91636]/50 bg-[#D91636]/18 px-3 py-2 text-xs text-[#FCA5A5]"
          role="alert"
        >
          {genericError}
        </div>
      )}

      <div className="border-t border-white/[0.08] p-3">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex gap-2">
          <input
            ref={inputRef}
            id={inputId}
            name="chatMessage"
            type="text"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              user ? "Write a message..." : "Sign in to chat with fans..."
            }
            maxLength={280}
            className="min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#090B10] px-3 py-2 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || rateLimitSeconds > 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F5B700] px-3.5 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] disabled:bg-white/[0.06] disabled:text-[#9CA3AF] cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? "..." : "Send"}</span>
          </button>
        </form>
        <div className="mt-1.5 flex items-center justify-end text-[10px] text-[#9CA3AF]">
          <span
            className={`font-mono font-semibold tabular-nums ${
              draft.length >= 280
                ? "text-[#F43F5E]"
                : draft.length > 240
                  ? "text-[#F5B700]"
                  : "text-[#9CA3AF]"
            }`}
          >
            {draft.length}/280
          </span>
        </div>
      </div>
    </div>
  );
}
