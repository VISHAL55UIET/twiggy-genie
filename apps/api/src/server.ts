import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";

createApp().listen(env.API_PORT, () => {
  logger.info(`Twiggy API listening on :${env.API_PORT}`);
});