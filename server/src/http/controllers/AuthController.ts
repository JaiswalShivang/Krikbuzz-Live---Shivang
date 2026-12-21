import type { Request, Response } from "express";
import { z } from "zod";
import type { AuthService } from "../../services/AuthService.js";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(100),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  handleSignup = async (req: Request, res: Response): Promise<void> => {
    const parsed = signupSchema.parse(req.body);
    const result = await this.authService.signup(parsed);
    res.status(201).json(result);
  };

  handleLogin = async (req: Request, res: Response): Promise<void> => {
    const parsed = loginSchema.parse(req.body);
    const result = await this.authService.login(parsed);
    res.status(200).json(result);
  };
}
