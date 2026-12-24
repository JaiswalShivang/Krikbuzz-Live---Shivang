"use client";

import { useCallback, useEffect, useState } from "react";
import {
  isIosSafariBrowser,
  isMobileWebEnvironment,
  type MobileEnvInput,
} from "@/lib/pwaInstall";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed";
    readonly platform: string;
  }>;
  prompt: () => Promise<void>;
}

function readCurrentEnv(): MobileEnvInput {
  if (typeof window === "undefined") {
    return {
      viewportWidth: 1440,
      hasCoarsePointer: false,
      userAgent: "",
      isStandalone: false,
    };
  }
  const nav = window.navigator as Navigator & { readonly standalone?: boolean };
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true;
  const hasCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
  return {
    viewportWidth: window.innerWidth,
    hasCoarsePointer,
    userAgent: window.navigator.userAgent,
    isStandalone,
  };
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isMobileEnv, setIsMobileEnv] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [iosSheetOpen, setIosSheetOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncEnvironment = () => {
      const env = readCurrentEnv();
      setIsMobileEnv(isMobileWebEnvironment(env));
      setIsIosSafari(isIosSafariBrowser(env.userAgent));
    };

    syncEnvironment();

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIosSheetOpen(false);
      syncEnvironment();
    };

    const widthQuery = window.matchMedia("(max-width: 1023px)");
    const pointerQuery = window.matchMedia("(pointer: coarse)");
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("resize", syncEnvironment);
    widthQuery.addEventListener("change", syncEnvironment);
    pointerQuery.addEventListener("change", syncEnvironment);
    standaloneQuery.addEventListener("change", syncEnvironment);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("resize", syncEnvironment);
      widthQuery.removeEventListener("change", syncEnvironment);
      pointerQuery.removeEventListener("change", syncEnvironment);
      standaloneQuery.removeEventListener("change", syncEnvironment);
    };
  }, []);

  const canShowInstall = isMobileEnv && (deferredPrompt !== null || isIosSafari);

  const triggerInstall = useCallback(async () => {
    if (!isMobileEnv) {
      return;
    }
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIosSafari) {
      setIosSheetOpen(true);
    }
  }, [deferredPrompt, isIosSafari, isMobileEnv]);

  const closeIosSheet = useCallback(() => {
    setIosSheetOpen(false);
  }, []);

  return {
    canShowInstall,
    iosSheetOpen,
    triggerInstall,
    closeIosSheet,
  };
}
