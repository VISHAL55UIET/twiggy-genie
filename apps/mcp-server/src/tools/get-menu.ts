import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { menuOutput, type MenuOutput } from "../schemas.js";
import { run, toQuery } from "./helpers.js";

export function registerGetMenu(server: McpServer, token: string) {
  server.registerTool(
    "get_menu",
    {
      title: "Get restaurant menu",
      description:
        "Menu of one restaurant, already filtered to dishes safe for the user's diet and allergens. " +
        "`hiddenByProfile` is how many dishes were removed. Set includeBlocked=true to see which dishes were hidden and why. " +
        "Each dish has etaMinutes (prep + travel), spiceLevel (0-5) and allergens.",
      inputSchema: {
        restaurantId: z.string().min(1).describe("e.g. R001"),
        includeBlocked: z.boolean().optional(),
      },
      outputSchema: menuOutput.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) =>
      run(() =>
        api<MenuOutput>(
          token,
          "GET",
          `/restaurants/${encodeURIComponent(a.restaurantId)}/menu${toQuery({ includeBlocked: a.includeBlocked })}`,
        ),
      ),
  );
}