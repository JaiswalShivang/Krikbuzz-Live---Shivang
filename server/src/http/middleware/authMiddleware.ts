import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "../../core/errors/AppError.js";
import type { AuthService } from "../../services/AuthService.js";

export interface AuthMiddleware {
  readonly requireAuth: RequestHandler;
  readonly requireAdmin: RequestHandler;
}

export function createAuthMiddleware(authService: AuthService): AuthMiddleware {
  const requireAuth: RequestHandler = async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      next(new AppError(401, "Missing or invalid Authorization header"));
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      next(new AppError(401, "Missing authentication token"));
      return;
    }

    try {
      req.user = await authService.authenticateToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin: RequestHandler = (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (req.user.role !== "ADMIN") {
      next(new AppError(403, "Admin role required"));
      return;
    }
    next();
  };

  return { requireAuth, requireAdmin };
}
