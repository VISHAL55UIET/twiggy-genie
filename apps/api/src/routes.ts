import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes.js";
import { cartRouter } from "./modules/cart/cart.routes.js";
import { groupCartsRouter } from "./modules/group-carts/group-carts.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { restaurantsRouter } from "./modules/restaurants/restaurants.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";

export const routes = Router();

routes.use(authRouter);

routes.use(usersRouter);
routes.use(restaurantsRouter);
routes.use(cartRouter);
routes.use(ordersRouter);
routes.use("/group-carts", groupCartsRouter);