import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { restaurantsRouter } from "./modules/restaurants/restaurants.routes.js";
export const routes = Router();
routes.use(authRouter);
routes.use(usersRouter);
routes.use(restaurantsRouter);