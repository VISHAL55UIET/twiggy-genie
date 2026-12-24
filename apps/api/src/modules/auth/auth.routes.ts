import { Router } from "express";
import { env } from "../../config/env.js";
import { notFoundError } from "../../lib/errors.js";
import { evalTokenSchema, loginSchema, signupSchema } from "./auth.schemas.js";
import { createEvalUser, login, signup } from "./auth.service.js";

export const authRouter = Router();

authRouter.post("/auth/signup", async (req, res) => {
  res.status(201).json(await signup(signupSchema.parse(req.body)));
});

authRouter.post("/auth/login", async (req, res) => {
  res.json(await login(loginSchema.parse(req.body)));
});

authRouter.post("/eval/token", async (req, res) => {
  if (!env.ENABLE_EVAL_TOKEN) throw notFoundError();
  res.status(201).json(await createEvalUser(evalTokenSchema.parse(req.body)));
});