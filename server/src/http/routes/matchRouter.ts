import { Router } from "express";
import type { AiController } from "../controllers/AiController.js";
import type { ChatController } from "../controllers/ChatController.js";
import type { MatchController } from "../controllers/MatchController.js";
import type { PredictionController } from "../controllers/PredictionController.js";
import type { AuthMiddleware } from "../middleware/authMiddleware.js";

export interface MatchRouterDependencies {
  readonly matchController: MatchController;
  readonly predictionController: PredictionController;
  readonly chatController: ChatController;
  readonly aiController: AiController;
  readonly authMiddleware: AuthMiddleware;
}

export function createMatchRouter(deps: MatchRouterDependencies): Router {
  const router = Router();
  router.get("/", deps.matchController.handleListMatches);
  router.get("/:id/balls", deps.matchController.handleGetBalls);
  router.get("/:id/summaries", deps.matchController.handleGetSummaries);
  router.post(
    "/:id/simulate",
    deps.authMiddleware.requireAuth,
    deps.authMiddleware.requireAdmin,
    deps.matchController.handleSimulateNextBall,
  );
  router.post(
    "/:id/predictions",
    deps.authMiddleware.requireAuth,
    deps.predictionController.handleSubmitPrediction,
  );
  router.get(
    "/:id/predictions/me",
    deps.authMiddleware.requireAuth,
    deps.predictionController.handleGetMyPredictions,
  );
  router.get(
    "/:id/leaderboard",
    deps.predictionController.handleGetLeaderboard,
  );
  router.get("/:id/chat", deps.chatController.handleGetMessages);
  router.post(
    "/:id/chat",
    deps.authMiddleware.requireAuth,
    deps.chatController.handlePostMessage,
  );
  router.post("/:id/ask", deps.aiController.handleAskMatch);
  return router;
}
