"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Mail,
  Radio,
  Sparkles,
  Target,
} from "lucide-react";
import { KrikbuzzLogoMark } from "@/components/KrikbuzzLogoMark";
import { apiClient, ApiError } from "@/lib/apiClient";
import { useMatchStore } from "@/store/useMatchStore";

export const ONBOARDED_STORAGE_KEY = "krikbuzz_onboarded_v1";
const DEMO_FAN_EMAIL = "demo.fan@krikbuzz.live";
const DEMO_FAN_PASS = "DemoFan@1234";

interface FirstTimeOnboardingProps {
  readonly open: boolean;
  readonly onFinishToHome: () => void;
}

type FeatureKey = 0 | 1 | 2;

const FEATURE_TABS: readonly {
  readonly id: FeatureKey;
  readonly code: string;
  readonly label: string;
  readonly caption: string;
  readonly Icon: typeof Radio;
}[] = [
  {
    id: 0,
    code: "01",
    label: "Live Stadium",
    caption:
      "Watch every delivery play out on a 60fps night stadium with zero-gap WebSocket replay.",
    Icon: Radio,
  },
  {
    id: 1,
    code: "02",
    label: "Over Calls",
    caption:
      "Lock your run-bucket call before each over begins and track live leaderboard swings.",
    Icon: Target,
  },
  {
    id: 2,
    code: "03",
    label: "Match AI",
    caption:
      "Ask anything about the match or jump into moderated fan chat—strictly verified from live ball data.",
    Icon: Sparkles,
  },
];

export function FirstTimeOnboarding({
  open,
  onFinishToHome,
}: FirstTimeOnboardingProps) {
  const [featureIdx, setFeatureIdx] = useState<FeatureKey>(0);
  const [mobileStep, setMobileStep] = useState<"preview" | "auth">("preview");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setAuth = useMatchStore((state) => state.setAuth);
  const onFinishRef = useRef(onFinishToHome);

  useEffect(() => {
    onFinishRef.current = onFinishToHome;
  });

  const completeOnboarding = () => {
    try {
      window.localStorage.setItem(ONBOARDED_STORAGE_KEY, "1");
    } catch {
      onFinishRef.current();
      return;
    }
    onFinishRef.current();
  };

  const completeRef = useRef(completeOnboarding);
  useEffect(() => {
    completeRef.current = completeOnboarding;
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    queueMicrotask(() => {
      setFeatureIdx(0);
      setMobileStep("preview");
      setAuthMode("login");
      setName("");
      setEmail("");
      setPassword("");
      setError(null);
      setShowPassword(false);
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        completeRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = setInterval(() => {
      setFeatureIdx((prev) => ((prev + 1) % 3) as FeatureKey);
    }, 4200);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) {
    return null;
  }

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response =
        authMode === "signup"
          ? await apiClient.signup({ email, password, name })
          : await apiClient.login({ email, password });
      setAuth(response.token, response.user);
      setPassword("");
      setName("");
      completeOnboarding();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Authentication failed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutoFill = () => {
    setAuthMode("login");
    setEmail(DEMO_FAN_EMAIL);
    setPassword(DEMO_FAN_PASS);
    setError(null);
  };

  const activeFeature = FEATURE_TABS[featureIdx];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#07080B] sm:p-6"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 75% 45% at 50% 0%, rgba(245,183,0,0.06), rgba(34,211,238,0.03) 45%, transparent 72%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Krikbuzz Live broadcast pass"
    >
      <div className="relative flex h-full w-full flex-col overflow-y-auto bg-[#101218] lg:grid lg:h-auto lg:max-h-[92vh] lg:max-w-[880px] lg:grid-cols-12 lg:overflow-hidden lg:rounded-xl lg:border lg:border-white/[0.12] lg:shadow-[0_32px_96px_rgba(0,0,0,0.88)]">
        <div
          className={`flex-col justify-between border-white/[0.08] bg-[#0C0E14] p-6 lg:col-span-6 lg:flex lg:border-r lg:p-8 ${
            mobileStep === "preview" ? "flex flex-1" : "hidden lg:flex"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <KrikbuzzLogoMark
                badgeSize={36}
                wordmarkSizeClass="text-2xl"
              />
              <button
                type="button"
                onClick={completeOnboarding}
                className="text-xs font-medium text-[#9CA3AF] transition hover:text-[#F4F5F7] cursor-pointer lg:hidden"
              >
                Skip →
              </button>
            </div>

            <div className="mt-4 inline-flex items-center gap-2 rounded-[4px] border border-white/[0.1] bg-[#171B24] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#22D3EE] uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22D3EE]" />
              <span>MATCHDAY CONTROL ROOM · 2026</span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-[#F4F5F7] sm:text-4xl">
              Built for every ball,{" "}
              <span className="text-[#F5B700]">every call.</span>
            </h2>

            <div
              className="mt-5 grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.08] bg-[#07080B] p-1"
              role="tablist"
              aria-label="Broadcast features"
            >
              {FEATURE_TABS.map(({ id, code, label }) => {
                const active = featureIdx === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFeatureIdx(id)}
                    className={`rounded-md px-2 py-2 text-left transition cursor-pointer ${
                      active
                        ? "bg-[#171B24] text-[#F4F5F7] shadow-[inset_0_-2px_0_#F5B700]"
                        : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                    }`}
                  >
                    <span className="block font-mono text-[9.5px] font-bold text-[#F5B700]">
                      {code}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] font-semibold">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.09] bg-[#101218] p-4">
              {featureIdx === 0 && (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D91636] px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-white uppercase">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      <span>LIVE TELEMETRY</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#22D3EE]">
                      138 KM/H · FULL
                    </span>
                  </div>

                  <svg
                    viewBox="0 0 320 112"
                    className="mt-3 h-[106px] w-full rounded-lg border border-white/[0.06] bg-[#07080B]"
                    aria-hidden="true"
                  >
                    <ellipse
                      cx="160"
                      cy="66"
                      rx="132"
                      ry="38"
                      fill="#0B1912"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                    />
                    <polygon
                      points="132,32 188,32 204,96 116,96"
                      fill="#232018"
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth="1"
                    />
                    <path
                      d="M162,36 Q156,64 148,84 L245,48"
                      fill="none"
                      stroke="#F5B700"
                      strokeWidth="2.5"
                    />
                    <circle cx="148" cy="84" r="4" fill="#22D3EE" />
                    <circle cx="245" cy="48" r="4.5" fill="#F5B700" />
                  </svg>

                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="font-mono text-xs font-semibold text-[#9CA3AF]">
                      IND · 17.2 OV
                    </span>
                    <span className="font-mono text-2xl font-bold text-[#F4F5F7] tabular-nums">
                      184/4
                    </span>
                  </div>
                </div>
              )}

              {featureIdx === 1 && (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#F4F5F7]">
                      OVER 4 · LOCK CALL
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#F5B700]">
                      +10 EXACT · +3 ADJ
                    </span>
                  </div>

                  <div className="mt-3.5 flex items-center gap-3">
                    <div className="relative inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] border-[#F5B700] bg-[#07080B]">
                      <div className="text-center leading-none">
                        <span className="block font-mono text-xs font-bold text-white">
                          4b
                        </span>
                        <span className="mt-0.5 block font-mono text-[8.5px] font-bold text-[#F5B700]">
                          OPEN
                        </span>
                      </div>
                    </div>
                    <div className="grid flex-1 grid-cols-3 gap-2">
                      <div className="rounded-lg border border-white/[0.1] bg-[#07080B] py-2.5 text-center font-mono text-xs text-[#9CA3AF]">
                        0-5
                      </div>
                      <div className="rounded-lg border border-[#F5B700] bg-[#F5B700]/14 py-2.5 text-center font-mono text-xs font-bold text-[#F5B700]">
                        6-10 ✓
                      </div>
                      <div className="rounded-lg border border-white/[0.1] bg-[#07080B] py-2.5 text-center font-mono text-xs text-[#9CA3AF]">
                        11+
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {featureIdx === 2 && (
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-white/[0.08] bg-[#171B24] px-3 py-2 text-xs font-medium text-[#F4F5F7]">
                    Who&apos;s striking fastest?
                  </div>
                  <div className="rounded-lg border border-white/[0.08] border-l-2 border-l-[#22D3EE] bg-[#07080B] px-3 py-2.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#22D3EE] uppercase">
                        Grounded · 18 deliveries
                      </span>
                      <Check className="h-3.5 w-3.5 text-[#22D3EE]" />
                    </div>
                    <p className="font-mono text-xs text-[#F4F5F7]">
                      M. Marsh — 23 (8) · SR 287.5
                    </p>
                  </div>
                </div>
              )}
            </div>

            <p className="mt-3.5 font-sans text-xs leading-relaxed text-[#9CA3AF]">
              {activeFeature.caption}
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 pt-4 lg:mt-8">
            <div className="flex items-center gap-1.5">
              {FEATURE_TABS.map((tab) => (
                <span
                  key={tab.id}
                  className={`h-1 rounded-full transition-all ${
                    featureIdx === tab.id
                      ? "w-6 bg-[#F5B700]"
                      : "w-2 bg-white/20"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMobileStep("auth")}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F5B700] px-4 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer lg:hidden"
            >
              <span>Continue to Access Pass</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`flex-col justify-between bg-[#101218] p-6 lg:col-span-6 lg:flex lg:p-8 ${
            mobileStep === "auth" ? "flex flex-1" : "hidden lg:flex"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileStep("preview")}
                className="text-xs font-medium text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer lg:hidden"
              >
                ← Features
              </button>
              <span className="hidden font-mono text-[10.5px] font-semibold tracking-wider text-[#9CA3AF] uppercase lg:inline">
                BROADCAST ACCESS PASS
              </span>
              <button
                type="button"
                onClick={completeOnboarding}
                className="text-xs font-medium text-[#9CA3AF] transition hover:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
              >
                Skip →
              </button>
            </div>

            <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#F4F5F7] sm:text-3xl">
              Join the Broadcast
            </h2>
            <p className="mt-1 font-sans text-xs text-[#9CA3AF]">
              Sign in to lock over predictions and post in live fan chat.
            </p>

            <div
              className="mt-4 grid grid-cols-2 rounded-lg border border-white/[0.08] bg-[#07080B] p-1"
              role="tablist"
              aria-label="Account mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "login"}
                onClick={() => {
                  setAuthMode("login");
                  setError(null);
                }}
                className={`h-8 rounded-md text-xs font-semibold transition cursor-pointer ${
                  authMode === "login"
                    ? "bg-[#171B24] text-[#F4F5F7]"
                    : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "signup"}
                onClick={() => {
                  setAuthMode("signup");
                  setError(null);
                }}
                className={`h-8 rounded-md text-xs font-semibold transition cursor-pointer ${
                  authMode === "signup"
                    ? "bg-[#171B24] text-[#F4F5F7]"
                    : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                }`}
              >
                Register
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAuthSubmit(e)}
              className="mt-4 space-y-3"
            >
              {authMode === "signup" && (
                <div>
                  <label
                    htmlFor="onboard-name"
                    className="mb-1 block text-xs font-medium text-[#9CA3AF]"
                  >
                    Display Name
                  </label>
                  <input
                    id="onboard-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="h-11 w-full rounded-lg border border-white/[0.14] bg-[#090B10] px-3.5 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="onboard-email"
                  className="mb-1 block text-xs font-medium text-[#9CA3AF]"
                >
                  Email Address
                </label>
                <div className="relative">
                  <input
                    id="onboard-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-11 w-full rounded-lg border border-white/[0.14] bg-[#090B10] pr-10 pl-3.5 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
                  />
                  <Mail
                    className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="onboard-password"
                  className="mb-1 block text-xs font-medium text-[#9CA3AF]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="onboard-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      authMode === "signup"
                        ? "new-password"
                        : "current-password"
                    }
                    required
                    minLength={authMode === "signup" ? 6 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-lg border border-white/[0.14] bg-[#090B10] pr-10 pl-3.5 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#9CA3AF] transition hover:bg-white/[0.06] hover:text-[#F4F5F7] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className="rounded-lg border border-[#D91636]/50 bg-[#D91636]/18 px-3 py-2 text-xs text-[#FCA5A5]"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#F5B700] text-sm font-bold text-[#07080B] transition hover:bg-[#FFC928] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {submitting
                    ? "Please wait..."
                    : authMode === "login"
                      ? "Enter Live Arena →"
                      : "Create Account →"}
                </span>
              </button>
            </form>
          </div>

          <div className="mt-5 space-y-3">
            {authMode === "login" && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.1] bg-[#171B24] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F4F5F7]">
                    Demo Fan Access
                  </div>
                  <div className="truncate font-mono text-[11px] text-[#9CA3AF]">
                    {DEMO_FAN_EMAIL}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAutoFill}
                  className="shrink-0 rounded-md px-2.5 py-1 font-mono text-xs font-bold text-[#22D3EE] transition hover:bg-[#22D3EE]/12 cursor-pointer"
                >
                  Auto-Fill
                </button>
              </div>
            )}

            <div className="border-t border-white/[0.08] pt-3">
              <button
                type="button"
                onClick={completeOnboarding}
                className="h-10 w-full rounded-lg border border-white/[0.14] text-xs font-medium text-[#E5E7EB] transition hover:border-white/30 hover:bg-white/[0.04] cursor-pointer"
              >
                Watch Live Without Signing In
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
