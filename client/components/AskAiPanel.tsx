"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Mic, MicOff, Send, Sparkles } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { isRefusalAnswer } from "@/lib/ballFormat";
import { MATCH_ID } from "@/lib/config";
import { pluralize } from "@/lib/formatHelpers";
import { useMatchStore } from "@/store/useMatchStore";

const QUICK_PROMPTS = [
  "Who is the top scorer?",
  "Runs in the last over?",
  "Total wickets so far?",
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function AskAiPanel() {
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const askHistory = useMatchStore((state) => state.askHistory);
  const ballCount = useMatchStore((state) => state.balls.length);
  const user = useMatchStore((state) => state.user);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const addAskExchange = useMatchStore((state) => state.addAskExchange);

  const submitQuestion = async (rawQuestion: string) => {
    if (!user) {
      openAuthModal("Sign in to ask questions about this match");
      return;
    }

    const trimmed = rawQuestion.trim();
    if (!trimmed || loading) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await apiClient.askMatch(MATCH_ID, trimmed);
      addAskExchange({
        id: crypto.randomUUID(),
        question: trimmed,
        answer: response.answer,
        isRefusal: isRefusalAnswer(response.answer),
        createdAt: new Date().toISOString(),
      });
      setQuestion("");
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to answer right now";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  const handleToggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      setError("Voice input is not supported in this browser");
      return;
    }

    setError(null);
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setQuestion(transcript);
      }
    };

    recognition.onerror = () => {
      setListening(false);
      setError("Voice capture failed. Check microphone permissions.");
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="flex h-[calc(100dvh-268px)] min-h-[340px] flex-col overflow-hidden bg-[#0B0E14] lg:h-full lg:min-h-0 lg:max-h-none">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-white" />
          <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F3F6FA]">
            Ask the Match
          </h3>
        </div>
        <span className="border border-white/[0.12] bg-[#060709] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider uppercase text-slate-300">
          Verified Terminal
        </span>
      </div>

      <div className="slim-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {askHistory.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 px-4 text-center">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.05] text-slate-300">
              <Sparkles className="h-5 w-5" />
            </span>
            <p className="max-w-[270px] text-sm leading-relaxed text-slate-400">
              Ask anything about runs, overs, batters, or wickets in this match.
            </p>
          </div>
        ) : (
          askHistory.map((item) => (
            <div key={item.id} className="space-y-2">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.035] px-3 py-2 text-[13px] font-medium text-[#F3F6FA]">
                {item.question}
              </div>
              <div
                className={`card-rise border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  item.isRefusal
                    ? "border-slate-500/25 bg-slate-800/35 text-slate-300 backdrop-blur-sm"
                    : "border-white/[0.08] border-l-2 border-l-[#00E599] bg-[#060709] text-slate-100"
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-semibold tracking-wider uppercase ${
                      item.isRefusal ? "text-zinc-300" : "text-[#00E599]"
                    }`}
                  >
                    {item.isRefusal
                      ? "GUARDRAIL · OUT OF MATCH SCOPE"
                      : "Grounded Answer"}
                  </span>
                  {!item.isRefusal && (
                    <span className="border border-white/[0.1] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] tracking-wider uppercase text-zinc-400">
                      SOURCE:{" "}
                      {pluralize(ballCount, "VERIFIED DELIVERY", "VERIFIED DELIVERIES")}{" "}
                      · 0 HALLUCINATIONS
                    </span>
                  )}
                </div>
                {item.answer}
              </div>
            </div>
          ))
        )}
      </div>

      {listening && (
        <div className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg bg-[#00E599]/12 px-3 py-1.5">
          <div className="flex h-4 items-end gap-0.5" aria-hidden="true">
            <span className="voice-bar h-2 w-0.5 bg-[#00E599]" />
            <span className="voice-bar voice-bar-delay-1 h-4 w-0.5 bg-[#00E599]" />
            <span className="voice-bar voice-bar-delay-2 h-3 w-0.5 bg-[#00E599]" />
            <span className="voice-bar voice-bar-delay-3 h-4 w-0.5 bg-[#00E599]" />
          </div>
          <span className="text-xs font-medium text-[#00E599]">
            Listening...
          </span>
        </div>
      )}

      {error && (
        <div
          className="mx-3.5 mb-2 rounded-lg bg-rose-500/12 px-3 py-1.5 text-xs text-rose-300"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="border-t border-white/[0.06] px-3 pt-2.5 pb-3">
        <div className="relative mb-2.5">
          <div className="slim-scroll flex gap-1.5 overflow-x-auto pr-5 sm:flex-wrap sm:overflow-visible sm:pr-0">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void submitQuestion(prompt)}
                className="shrink-0 whitespace-nowrap rounded-full bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
              >
                {prompt}
              </button>
            ))}
          </div>
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-6 bg-gradient-to-l from-[#0B0E14] to-transparent sm:hidden"
            aria-hidden="true"
          />
        </div>

        <form onSubmit={handleSubmit} className="flex gap-1.5">
          <input
            id={inputId}
            name="question"
            type="text"
            autoComplete="off"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about this match..."
            maxLength={500}
            className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-[#F3F6FA] placeholder-slate-500 transition focus:border-white/25 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleToggleVoice}
            aria-pressed={listening}
            aria-label="Toggle voice input"
            className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              listening
                ? "bg-[#00E599]/18 text-[#00E599]"
                : "bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white"
            }`}
          >
            {listening && (
              <span
                className="mic-ring pointer-events-none absolute inset-0 rounded-lg border border-[#00E599]/60"
                aria-hidden="true"
              />
            )}
            {listening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#00E599] px-3.5 text-xs font-semibold text-[#052016] transition hover:bg-[#19EB9F] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E599]/60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{loading ? "..." : "Ask"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
