import { Router } from "express";
import type { AuthController } from "../controllers/AuthController.js";

export function createAuthRouter(authController: AuthController): Router {
  const router = Router();
  router.post("/signup", authController.handleSignup);
  router.post("/login", authController.handleLogin);
  return router;
}
