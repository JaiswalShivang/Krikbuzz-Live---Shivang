import { Router, type NextFunction, type Request, type Response } from "express";
import { AppError } from "../../core/errors/AppError.js";
import type { IRateLimiter } from "../../core/interfaces/IRateLimiter.js";
import type { AuthController } from "../controllers/AuthController.js";

export interface AuthRateLimitOptions {
  readonly rateLimiter: IRateLimiter;
  readonly maxRequests: number;
  readonly windowMs: number;
}

export function createAuthRouter(
  authController: AuthController,
  rateLimit?: AuthRateLimitOptions,
): Router {
  const router = Router();

  const guard = async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    if (!rateLimit) {
      next();
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const allowed = await rateLimit.rateLimiter.allow(
      `ratelimit:auth:${ip}`,
      rateLimit.maxRequests,
      rateLimit.windowMs,
    );
    if (!allowed) {
      next(new AppError(429, "Too many authentication requests, try again later"));
      return;
    }
    next();
  };

  router.post("/signup", guard, authController.handleSignup);
  router.post("/login", guard, authController.handleLogin);
  return router;
}
