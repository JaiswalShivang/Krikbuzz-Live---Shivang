import { Router } from "express";
import type { AiController } from "../controllers/AiController.js";
import type { AuthController } from "../controllers/AuthController.js";
import type { ChatController } from "../controllers/ChatController.js";
import type { HealthController } from "../controllers/HealthController.js";
import type { MatchController } from "../controllers/MatchController.js";
import type { PredictionController } from "../controllers/PredictionController.js";
import type { PushController } from "../controllers/PushController.js";
import type { AuthMiddleware } from "../middleware/authMiddleware.js";
import { createAuthRouter, type AuthRateLimitOptions } from "./authRouter.js";
import { createMatchRouter } from "./matchRouter.js";
import { createPushRouter } from "./pushRouter.js";

export interface ApiRouterDependencies {
  readonly healthController: HealthController;
  readonly authController: AuthController;
  readonly matchController: MatchController;
  readonly predictionController: PredictionController;
  readonly chatController: ChatController;
  readonly aiController: AiController;
  readonly pushController?: PushController;
  readonly authMiddleware: AuthMiddleware;
  readonly authRateLimit?: AuthRateLimitOptions;
}

export function createApiRouter(deps: ApiRouterDependencies): Router {
  const router = Router();
  router.get("/health", deps.healthController.handleHealth);
  router.get("/ready", deps.healthController.handleReady);
  router.get("/metrics", deps.healthController.handleMetrics);
  router.use("/auth", createAuthRouter(deps.authController, deps.authRateLimit));
  if (deps.pushController) {
    router.use("/push", createPushRouter(deps.pushController));
  }
  router.use(
    "/matches",
    createMatchRouter({
      matchController: deps.matchController,
      predictionController: deps.predictionController,
      chatController: deps.chatController,
      aiController: deps.aiController,
      authMiddleware: deps.authMiddleware,
    }),
  );
  return router;
}
