"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Send, Sparkles } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { isRefusalAnswer } from "@/lib/ballFormat";
import { useMatchStore } from "@/store/useMatchStore";

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#FFFFFF]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={idx} className="italic text-[#E5E7EB]">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#171B24] px-1 py-0.5 font-mono text-[12px] text-[#22D3EE]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

function renderFormattedAnswer(answer: string): ReactNode {
  const lines = answer
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return <p>{renderInlineMarkdown(answer.trim())}</p>;
  }

  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#22D3EE]"
                aria-hidden="true"
              />
              <span>{renderInlineMarkdown(bulletMatch[1])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

const QUICK_PROMPTS = [
  "Who is the top scorer?",
  "Runs in the last over?",
  "Total wickets so far?",
];

interface AskAiPanelProps {
  readonly promptRequest?: {
    readonly prompt: string;
    readonly seq: number;
  } | null;
}

export function AskAiPanel({ promptRequest = null }: AskAiPanelProps) {
  const inputId = useId();
  const lastPromptSeqRef = useRef(0);
  const [question, setQuestion] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const askHistory = useMatchStore((state) => state.askHistory);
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
    setQuestion("");
    setPendingQuestion(trimmed);

    try {
      const response = await apiClient.askMatch(activeMatchId, trimmed);
      addAskExchange({
        id: crypto.randomUUID(),
        question: trimmed,
        answer: response.answer,
        isRefusal: isRefusalAnswer(response.answer),
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      setQuestion(trimmed);
      const message =
        err instanceof ApiError ? err.message : "Failed to answer right now";
      setError(message);
    } finally {
      setPendingQuestion(null);
      setLoading(false);
    }
  };

  const submitQuestionRef = useRef(submitQuestion);
  useEffect(() => {
    submitQuestionRef.current = submitQuestion;
  });

  useEffect(() => {
    if (!promptRequest || promptRequest.seq <= lastPromptSeqRef.current) {
      return;
    }
    lastPromptSeqRef.current = promptRequest.seq;
    queueMicrotask(() => {
      setQuestion(promptRequest.prompt);
      void submitQuestionRef.current(promptRequest.prompt);
    });
  }, [promptRequest]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="flex h-[min(520px,calc(100dvh-250px))] min-h-[320px] flex-col overflow-hidden bg-[#101218] lg:h-full lg:min-h-0 lg:max-h-none">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#22D3EE]" />
          <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F4F5F7]">
            Ask the Match
          </h3>
        </div>
      </div>

      <div className="slim-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {pendingQuestion && (
          <div className="space-y-2">
            <div className="ml-6 rounded-xl rounded-tr-sm border border-white/[0.08] bg-[#171B24] px-3.5 py-2 text-[13px] font-medium text-[#F4F5F7]">
              {pendingQuestion}
            </div>
            <div
              role="status"
              className="mr-3 flex items-center gap-2 rounded-xl rounded-tl-sm border border-white/[0.08] border-l-2 border-l-[#22D3EE] bg-[#0B0E14] px-3.5 py-2.5 text-[12.5px] text-[#9CA3AF]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#22D3EE] animate-pulse" />
              <span>Checking match data...</span>
            </div>
          </div>
        )}
        {askHistory.length === 0 && !pendingQuestion ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 px-4 text-center">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#171B24] text-[#22D3EE]">
              <Sparkles className="h-5 w-5" />
            </span>
            <p className="max-w-[270px] text-sm leading-relaxed text-[#9CA3AF]">
              Ask anything about runs, overs, batters, or wickets in this match.
            </p>
          </div>
        ) : (
          askHistory.map((item) => (
            <div key={item.id} className="space-y-2">
              <div className="ml-6 rounded-xl rounded-tr-sm border border-white/[0.08] bg-[#171B24] px-3.5 py-2 text-[13px] font-medium text-[#F4F5F7]">
                {item.question}
              </div>
              <div
                className={`card-rise mr-3 rounded-xl rounded-tl-sm border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  item.isRefusal
                    ? "border-white/[0.1] bg-[#0B0D12] text-[#9CA3AF]"
                    : "border-white/[0.08] border-l-2 border-l-[#22D3EE] bg-[#0B0E14] text-[#E5E7EB]"
                }`}
              >
                {item.isRefusal && (
                  <div className="mb-1 text-[10.5px] font-semibold tracking-wide uppercase text-[#9CA3AF]">
                    Out of match scope
                  </div>
                )}
                {renderFormattedAnswer(item.answer)}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div
          className="mx-3.5 mb-2 rounded-lg border border-[#D91636]/50 bg-[#D91636]/18 px-3 py-1.5 text-xs text-[#FCA5A5]"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="border-t border-white/[0.08] px-3 pt-2.5 pb-3">
        <div className="relative mb-2.5">
          <div className="slim-scroll flex gap-1.5 overflow-x-auto pr-5 sm:flex-wrap sm:overflow-visible sm:pr-0">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void submitQuestion(prompt)}
                className="shrink-0 whitespace-nowrap rounded-full border border-white/[0.08] bg-[#171B24] px-3 py-1.5 text-xs font-medium text-[#F4F5F7] transition hover:border-[#F5B700]/40 hover:text-[#F5B700] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
              >
                {prompt}
              </button>
            ))}
          </div>
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-6 bg-gradient-to-l from-[#101218] to-transparent sm:hidden"
            aria-hidden="true"
          />
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            id={inputId}
            name="question"
            type="text"
            autoComplete="off"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about this match..."
            maxLength={500}
            className="min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#090B10] px-3 py-2 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#F5B700] px-3.5 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{loading ? "..." : "Ask"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
