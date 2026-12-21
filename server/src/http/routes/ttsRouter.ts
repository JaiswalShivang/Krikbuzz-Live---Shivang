import express, {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import type {
  ITtsSynthesizer,
  TtsExcitement,
} from "../../infrastructure/tts/EdgeTtsSynthesizer.js";
import { LruTtsCache } from "../../infrastructure/tts/LruTtsCache.js";

const MAX_TEXT_LENGTH = 140;
const CONTROL_AND_UNSAFE_CHARS = /[<>&\u0000-\u001F\u007F]/g;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10_000;

export interface TtsRouterDependencies {
  readonly synthesizer: ITtsSynthesizer;
  readonly cache?: LruTtsCache;
  readonly logger: ILogger;
  readonly now?: () => number;
}

class InMemoryIpRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly now: () => number,
  ) {}

  allow(ip: string): boolean {
    const current = this.now();
    const active = (this.buckets.get(ip) ?? []).filter(
      (timestamp) => current - timestamp < this.windowMs,
    );
    if (active.length >= this.maxRequests) {
      this.buckets.set(ip, active);
      return false;
    }
    active.push(current);
    this.buckets.set(ip, active);
    return true;
  }
}

export function sanitizeTtsText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_TEXT_LENGTH) {
    return null;
  }
  const cleaned = trimmed.replace(CONTROL_AND_UNSAFE_CHARS, "").trim();
  if (cleaned.length === 0) {
    return null;
  }
  return cleaned;
}

export function createTtsRouter(deps: TtsRouterDependencies): Router {
  const router = Router();
  const cache = deps.cache ?? new LruTtsCache(40, 5 * 60 * 1000, deps.now);
  const limiter = new InMemoryIpRateLimiter(
    RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_MS,
    deps.now ?? Date.now,
  );

  router.use(express.json({ limit: "2kb" }));

  router.post(
    "/",
    async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
      const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
      if (!limiter.allow(ip)) {
        res.status(429).json({ error: "Too many TTS requests" });
        return;
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body["text"] !== "string") {
        res.status(400).json({ error: "text is required" });
        return;
      }

      const rawText = body["text"];
      const trimmed = rawText.trim();
      if (trimmed.length === 0 || trimmed.length > MAX_TEXT_LENGTH) {
        res
          .status(400)
          .json({ error: "text must be between 1 and 140 characters" });
        return;
      }

      const sanitized = trimmed.replace(CONTROL_AND_UNSAFE_CHARS, "").trim();
      if (sanitized.length === 0) {
        res.status(400).json({ error: "text contains no speakable content" });
        return;
      }

      const rawExcitement = body["excitement"];
      let excitement: TtsExcitement = "normal";
      if (rawExcitement !== undefined) {
        if (rawExcitement !== "normal" && rawExcitement !== "high") {
          res
            .status(400)
            .json({ error: "excitement must be 'normal' or 'high'" });
          return;
        }
        excitement = rawExcitement;
      }

      const cacheKey = `${excitement}:${sanitized}`;
      const cached = cache.get(cacheKey);
      if (cached) {
        res
          .status(200)
          .set("Content-Type", "audio/mpeg")
          .set("Cache-Control", "no-store")
          .send(cached);
        return;
      }

      try {
        const audio = await deps.synthesizer.synthesize(sanitized, excitement);
        if (!audio || audio.length === 0) {
          res.status(204).end();
          return;
        }

        cache.set(cacheKey, audio);
        res
          .status(200)
          .set("Content-Type", "audio/mpeg")
          .set("Cache-Control", "no-store")
          .send(audio);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unknown TTS failure";
        deps.logger.warn("tts route failed", {
          excitement,
          error: message,
        });
        res.status(204).end();
      }
    },
  );

  return router;
}
