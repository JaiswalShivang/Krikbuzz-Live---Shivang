"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Send, ShieldAlert, Timer } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { MATCH_ID } from "@/lib/config";
import { useMatchStore } from "@/store/useMatchStore";

const AVATAR_TONES = [
  "bg-emerald-500/15 text-emerald-300",
  "bg-sky-500/15 text-sky-300",
  "bg-amber-500/15 text-amber-300",
  "bg-teal-500/15 text-teal-300",
  "bg-slate-500/20 text-slate-200",
] as const;

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]!;
}

const POLL_STORAGE_KEY = "krikbuzz_fan_poll_v1";

function loadStoredPollVote(): "IND" | "AUS" | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const val = window.localStorage.getItem(POLL_STORAGE_KEY);
    return val === "IND" || val === "AUS" ? val : null;
  } catch {
    return null;
  }
}

export function FanChatPanel() {
  const inputId = useId();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  const [recentSendTimes, setRecentSendTimes] = useState<readonly number[]>([]);
  const [genericError, setGenericError] = useState<string | null>(null);
  const [pollVote, setPollVote] = useState<"IND" | "AUS" | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const chat = useMatchStore((state) => state.chat);
  const user = useMatchStore((state) => state.user);
  const token = useMatchStore((state) => state.token);
  const teamA = useMatchStore((state) => state.teamA);
  const teamB = useMatchStore((state) => state.teamB);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const addChatMessage = useMatchStore((state) => state.addChatMessage);

  useEffect(() => {
    const saved = loadStoredPollVote();
    if (saved) {
      queueMicrotask(() => setPollVote(saved));
    }
  }, []);

  const handlePollVote = (team: "IND" | "AUS") => {
    setPollVote(team);
    try {
      window.localStorage.setItem(POLL_STORAGE_KEY, team);
    } catch {
      return;
    }
  };

  const indPct = pollVote === "IND" ? 64 : pollVote === "AUS" ? 56 : 60;
  const ausPct = 100 - indPct;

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

    try {
      const clientMsgId = crypto.randomUUID();
      const response = await apiClient.sendChatMessage(
        MATCH_ID,
        trimmed,
        token,
        clientMsgId,
      );
      addChatMessage(response.message);
      const now = Date.now();
      setRecentSendTimes((prev) => [
        ...prev.filter((ts) => now - ts < 10000),
        now,
      ]);
      setDraft("");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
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
    <div className="flex h-[calc(100dvh-268px)] min-h-[340px] flex-col overflow-hidden bg-[#0B0E14] lg:h-full lg:min-h-0 lg:max-h-none">
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F3F6FA]">
          Fan Chat
        </h3>
        <span className="border border-white/[0.12] bg-[#060709] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider uppercase text-zinc-300">
          Moderated
        </span>
      </div>

      <div className="shrink-0 border-b border-white/[0.06] bg-[#080B10] px-4 py-2">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-medium text-zinc-300">Who wins from here?</span>
          <div className="flex items-center gap-1.5">
            {(["IND", "AUS"] as const).map((team) => {
              const code = team === "IND" ? teamA : teamB;
              const selected = pollVote === team;
              return (
                <button
                  key={team}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handlePollVote(team)}
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition cursor-pointer ${
                    selected
                      ? team === "IND"
                        ? "border-blue-400/60 bg-blue-500/20 text-blue-200"
                        : "border-amber-400/60 bg-amber-500/20 text-amber-200"
                      : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
                  }`}
                >
                  {code} {team === "IND" ? `${indPct}%` : `${ausPct}%`}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full bg-[#2563EB] transition-[width] duration-300"
            style={{ width: `${indPct}%` }}
          />
          <div className="h-full flex-1 bg-[#EAB308]" />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-5 bg-gradient-to-b from-[#0B0E14] to-transparent"
          aria-hidden="true"
        />
        <div className="slim-scroll h-full space-y-2.5 overflow-y-auto px-4 py-3.5">
        {chat.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            No messages yet. Say hello to fellow fans.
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
                className={`flex gap-2.5 rounded-xl px-3 py-2.5 transition-colors ${
                  isSelf
                    ? "border border-[#00E599]/22 bg-[#00E599]/[0.08]"
                    : "border border-white/[0.05] bg-white/[0.03]"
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
                          isSelf ? "text-[#00E599]" : "text-slate-200"
                        }`}
                      >
                        {msg.userName}
                      </span>
                      {isAdmin && (
                        <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-amber-300">
                          Admin
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="break-words text-[13px] leading-snug text-slate-200">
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
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg bg-amber-500/12 px-3 py-2 text-xs text-amber-300"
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
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg bg-rose-500/12 px-3 py-2 text-xs text-rose-300"
          role="alert"
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{moderationError}</span>
        </div>
      )}

      {genericError && (
        <div
          className="mx-3.5 mb-2 rounded-lg bg-rose-500/12 px-3 py-2 text-xs text-rose-300"
          role="alert"
        >
          {genericError}
        </div>
      )}

      <div className="border-t border-white/[0.06] p-3">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex gap-2"
        >
          <input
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
            className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-[#F3F6FA] placeholder-zinc-400 transition focus:border-white/25 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || rateLimitSeconds > 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#00E599] px-3.5 text-xs font-semibold text-[#052016] transition hover:bg-[#19EB9F] disabled:bg-white/[0.05] disabled:text-zinc-400 cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E599]/60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>
        <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400">
          <span className="rounded-full bg-white/[0.04] px-2 py-0.5 font-mono tabular-nums text-zinc-300">
            {Math.min(5, recentSendTimes.length)}/5 · 10s limit
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              draft.length >= 280
                ? "text-rose-400"
                : draft.length > 240
                  ? "text-amber-400"
                  : "text-zinc-400"
            }`}
          >
            {draft.length}/280
          </span>
        </div>
      </div>
    </div>
  );
}
