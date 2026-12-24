"use client";

import { PlusSquare, Share, X } from "lucide-react";

interface IosInstallSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function IosInstallSheet({ open, onClose }: IosInstallSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#101218] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#22D3EE] uppercase">
              Mobile Web App
            </p>
            <h2
              id="ios-install-title"
              className="mt-1 font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase"
            >
              Install Krikbuzz Live
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#171B24] text-[#9CA3AF] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-4 space-y-3 text-sm text-[#D1D5DB]">
          <li className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#171B24] p-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#22D3EE]/15 text-[#22D3EE]">
              <Share className="h-4 w-4" />
            </span>
            <span>
              Tap the <strong className="text-white">Share</strong> button in
              Safari&apos;s toolbar.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#171B24] p-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5B700]/15 text-[#F5B700]">
              <PlusSquare className="h-4 w-4" />
            </span>
            <span>
              Scroll down and tap{" "}
              <strong className="text-white">Add to Home Screen</strong>.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-10 w-full rounded-xl bg-[#F5B700] text-sm font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
