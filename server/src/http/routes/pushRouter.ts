import { Router } from "express";
import type { PushController } from "../controllers/PushController.js";

export function createPushRouter(controller: PushController): Router {
  const router = Router();
  router.get("/vapid-public-key", controller.handleGetVapidPublicKey);
  router.post("/subscribe", controller.handleSubscribe);
  router.delete("/subscribe", controller.handleUnsubscribe);
  return router;
}
