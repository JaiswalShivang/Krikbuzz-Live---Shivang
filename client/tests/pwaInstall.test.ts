import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isIosSafariBrowser,
  isMobileWebEnvironment,
} from "../lib/pwaInstall.ts";

describe("PWA mobile-only install detection", () => {
  it("returns false on laptop and desktop viewports", () => {
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 1440,
        hasCoarsePointer: false,
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        isStandalone: false,
      }),
      false,
    );
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 1280,
        hasCoarsePointer: true,
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        isStandalone: false,
      }),
      false,
    );
  });

  it("returns false on a narrow laptop browser window with fine pointer", () => {
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 600,
        hasCoarsePointer: false,
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        isStandalone: false,
      }),
      false,
    );
  });

  it("returns true on mobile web browsers when not yet installed", () => {
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 390,
        hasCoarsePointer: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
        isStandalone: false,
      }),
      true,
    );
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 390,
        hasCoarsePointer: true,
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1",
        isStandalone: false,
      }),
      true,
    );
  });

  it("returns false when already running as installed standalone PWA", () => {
    assert.equal(
      isMobileWebEnvironment({
        viewportWidth: 390,
        hasCoarsePointer: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
        isStandalone: true,
      }),
      false,
    );
  });

  it("detects iOS Safari only and excludes non-Safari iOS browsers", () => {
    assert.equal(
      isIosSafariBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1",
      ),
      true,
    );
    assert.equal(
      isIosSafariBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 CriOS/130.0.0.0 Mobile/15E148 Safari/604.1",
      ),
      false,
    );
    assert.equal(
      isIosSafariBrowser(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
      ),
      false,
    );
  });
});
