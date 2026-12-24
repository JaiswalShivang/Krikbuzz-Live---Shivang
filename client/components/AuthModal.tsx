"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Mail, X } from "lucide-react";
import { KrikbuzzLogoMark } from "@/components/KrikbuzzLogoMark";
import { apiClient, ApiError } from "@/lib/apiClient";
import { useMatchStore } from "@/store/useMatchStore";

type AuthMode = "login" | "signup";

const DEMO_FAN_EMAIL = "demo.fan@krikbuzz.live";
const DEMO_FAN_PASS = "DemoFan@1234";

export function AuthModal() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const open = useMatchStore((state) => state.authModalOpen);
  const reason = useMatchStore((state) => state.authModalReason);
  const closeAuthModal = useMatchStore((state) => state.closeAuthModal);
  const setAuth = useMatchStore((state) => state.setAuth);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAuthModal();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, closeAuthModal]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response =
        mode === "signup"
          ? await apiClient.signup({ email, password, name })
          : await apiClient.login({ email, password });
      setAuth(response.token, response.user);
      setPassword("");
      setName("");
      setShowPassword(false);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Authentication failed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoQuickFill = () => {
    setMode("login");
    setEmail(DEMO_FAN_EMAIL);
    setPassword(DEMO_FAN_PASS);
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-[420px] overflow-hidden rounded-t-xl border border-white/[0.12] bg-[#101218] shadow-2xl sm:rounded-xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close modal"
          className="absolute top-4 right-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.12] bg-[#171B24] text-[#9CA3AF] transition hover:border-white/25 hover:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="border-b border-white/[0.08] bg-[#0C0E14] px-6 pt-6 pb-5 text-center">
          <KrikbuzzLogoMark
            badgeSize={48}
            stacked
            wordmarkSizeClass="text-[32px]"
          />
        </div>

        <div className="px-6 py-6">
          <div className="text-center">
            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-extrabold tracking-tight text-[#F4F5F7]"
            >
              {mode === "login" ? "Join the Broadcast" : "Create Broadcast Pass"}
            </h2>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              {reason ?? "Sign in to lock over predictions and post in live fan chat."}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="auth-name-input"
                  className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
                >
                  Display Name
                </label>
                <input
                  id="auth-name-input"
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
                htmlFor="auth-email-input"
                className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
              >
                Email Address
              </label>
              <div className="relative">
                <input
                  id="auth-email-input"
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
                htmlFor="auth-password-input"
                className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  id="auth-password-input"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  required
                  minLength={mode === "signup" ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-lg border border-white/[0.14] bg-[#090B10] pr-10 pl-3.5 text-sm text-[#F4F5F7] placeholder-[#9CA3AF] transition focus:border-[#F5B700] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#9CA3AF] transition hover:bg-white/[0.06] hover:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60"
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
              className="mt-1 h-11 w-full rounded-lg bg-[#F5B700] text-sm font-bold text-[#07080B] transition hover:bg-[#FFC928] active:scale-[0.99] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Enter Live Arena →"
                  : "Create Account →"}
            </button>

            {mode === "login" && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.1] bg-[#171B24] px-3.5 py-2.5">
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
                  onClick={handleDemoQuickFill}
                  className="shrink-0 rounded-md px-2.5 py-1 font-mono text-xs font-bold text-[#22D3EE] transition hover:bg-[#22D3EE]/12 cursor-pointer"
                >
                  Auto-Fill
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={closeAuthModal}
              className="h-10 w-full rounded-lg border border-white/[0.14] bg-transparent text-xs font-medium text-[#E5E7EB] transition hover:border-white/30 hover:bg-white/[0.04] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
            >
              Watch Live Without Signing In
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-[#9CA3AF]">
            {mode === "login" ? "Don't have an account? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
              }}
              className="font-semibold text-[#22D3EE] transition hover:underline cursor-pointer"
            >
              {mode === "login" ? "Sign Up" : "Sign In"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
