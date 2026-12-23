"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { useMatchStore } from "@/store/useMatchStore";

type AuthMode = "login" | "signup";

export function AuthModal() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Authentication failed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C10]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-xl border border-white/[0.09] bg-[#11161F] shadow-2xl">
        <div className="flex items-start justify-between px-5 pt-4 pb-3">
          <div>
            <h2
              id="auth-modal-title"
              className="text-base font-semibold text-[#F3F6FA]"
            >
              {mode === "login" ? "Sign in to Krikbuzz" : "Create your account"}
            </h2>
            {reason && (
              <p className="mt-1 text-xs text-slate-400">{reason}</p>
            )}
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close modal"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.08] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-5 grid grid-cols-2 rounded-lg bg-[#0B0F17] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-md py-1.5 transition cursor-pointer ${
              mode === "login"
                ? "bg-white/[0.1] text-[#F3F6FA]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-md py-1.5 transition cursor-pointer ${
              mode === "signup"
                ? "bg-white/[0.1] text-[#F3F6FA]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 p-5">
          {mode === "signup" && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-400">
                Display name
              </span>
              <input
                id="auth-name-input"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-[#F3F6FA] placeholder-slate-500 transition focus:border-white/25 focus:outline-none"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-400">
              Email
            </span>
            <input
              id="auth-email-input"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@krikbuzz.live"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-[#F3F6FA] placeholder-slate-500 transition focus:border-white/25 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-400">
              Password
            </span>
            <input
              id="auth-password-input"
              name="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-[#F3F6FA] placeholder-slate-500 transition focus:border-white/25 focus:outline-none"
            />
          </label>

          {error && (
            <div
              className="rounded-lg bg-rose-500/12 px-3 py-2 text-xs text-rose-300"
              role="alert"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full rounded-lg bg-[#00E599] py-2.5 text-sm font-semibold text-[#052016] transition hover:bg-[#19EB9F] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E599]/60"
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
                ? "Continue"
                : "Create account"}
          </button>

          {mode === "login" && (
            <div className="mt-3 rounded-lg border border-dashed border-white/[0.18] bg-[#0B0F17] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-zinc-300">
                  Quick Demo Access
                </span>
                <span className="text-[10px] text-zinc-400">
                  Local / Demo emails
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("demo.fan@krikbuzz.live");
                    setError(null);
                  }}
                  className="rounded border border-white/[0.1] bg-white/[0.04] px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.1] cursor-pointer"
                >
                  Fill Demo Fan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("admin@krikbuzz.live");
                    setError(null);
                  }}
                  className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/18 cursor-pointer"
                >
                  Fill Demo Admin
                </button>
              </div>
              <p className="mt-2 text-[10px] leading-snug text-zinc-400">
                Enter your seeded or signed-up password to continue.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={closeAuthModal}
            className="w-full rounded-lg border border-white/[0.1] bg-transparent py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05] hover:text-white cursor-pointer"
          >
            Continue as guest
          </button>
        </form>
      </div>
    </div>
  );
}
