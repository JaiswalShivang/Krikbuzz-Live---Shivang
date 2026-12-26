import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";
import { ZodError } from "zod";
import type { AppConfig } from "../config/env.js";
import { AppError } from "../core/errors/AppError.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IRateLimiter } from "../core/interfaces/IRateLimiter.js";
import type { AiMatchService } from "../services/AiMatchService.js";
import type { AuthService } from "../services/AuthService.js";
import type { ChatService } from "../services/ChatService.js";
import type { MatchService } from "../services/MatchService.js";
import type { MatchSimulationService } from "../services/MatchSimulationService.js";
import type { PredictionService } from "../services/PredictionService.js";
import type { PushNotificationService } from "../services/PushNotificationService.js";
import type { RuntimeMetrics } from "../services/RuntimeMetrics.js";
import { AiController } from "./controllers/AiController.js";
import { AuthController } from "./controllers/AuthController.js";
import { ChatController } from "./controllers/ChatController.js";
import {
  HealthController,
  type HealthDependencies,
} from "./controllers/HealthController.js";
import { MatchController } from "./controllers/MatchController.js";
import { PredictionController } from "./controllers/PredictionController.js";
import { PushController } from "./controllers/PushController.js";
import { createAuthMiddleware } from "./middleware/authMiddleware.js";
import { createCorsMiddleware } from "./middleware/corsMiddleware.js";
import type { ITtsSynthesizer } from "../infrastructure/tts/EdgeTtsSynthesizer.js";
import { createApiRouter } from "./routes/apiRouter.js";
import { createTtsRouter } from "./routes/ttsRouter.js";

export interface AppDependencies {
  readonly config: AppConfig;
  readonly logger: ILogger;
  readonly authService: AuthService;
  readonly matchService: MatchService;
  readonly simulationService: MatchSimulationService;
  readonly predictionService: PredictionService;
  readonly chatService: ChatService;
  readonly aiService: AiMatchService;
  readonly pushService?: PushNotificationService;
  readonly ttsSynthesizer?: ITtsSynthesizer;
  readonly rateLimiter?: IRateLimiter;
  readonly healthDeps?: HealthDependencies;
  readonly metrics?: RuntimeMetrics;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(createCorsMiddleware(deps.config.frontendUrls));
  if (deps.ttsSynthesizer) {
    app.use(
      "/api/tts",
      createTtsRouter({
        synthesizer: deps.ttsSynthesizer,
        logger: deps.logger,
      }),
    );
  }

  app.use(express.json({ limit: "1mb" }));

  const healthController = new HealthController(
    deps.healthDeps ?? {
      instanceId: deps.config.instanceId,
      metrics: deps.metrics,
    },
  );
  const authController = new AuthController(deps.authService);
  const matchController = new MatchController(
    deps.matchService,
    deps.simulationService,
  );
  const predictionController = new PredictionController(deps.predictionService);
  const chatController = new ChatController(deps.chatService);
  const aiController = new AiController(deps.aiService);
  const pushController = deps.pushService
    ? new PushController(deps.pushService)
    : undefined;
  const authMiddleware = createAuthMiddleware(deps.authService);

  app.use(
    "/api",
    createApiRouter({
      healthController,
      authController,
      matchController,
      predictionController,
      chatController,
      aiController,
      pushController,
      authMiddleware,
      authRateLimit: deps.rateLimiter
        ? {
            rateLimiter: deps.rateLimiter,
            maxRequests: deps.config.authRateLimitMax,
            windowMs: deps.config.authRateLimitWindowMs,
          }
        : undefined,
    }),
  );

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not Found" });
  });

  app.use(
    (err: Error, _req: Request, res: Response, _next: NextFunction): void => {
      if (
        err instanceof SyntaxError &&
        "status" in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({ error: "Invalid JSON payload" });
        return;
      }

      if (err instanceof AppError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }

      if (err instanceof ZodError) {
        res.status(400).json({
          error: "Validation failed",
          details: err.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
        return;
      }

      if (err.message.startsWith("Origin not allowed by CORS")) {
        res.status(403).json({ error: err.message });
        return;
      }

      deps.logger.error("unhandled http error", { error: err.message });
      res.status(500).json({ error: "Internal Server Error" });
    },
  );

  return app;
}
