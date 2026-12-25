import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { api } from "../client/api-client.js";
import { previewOutput, type PreviewOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerPreviewOrder(server: McpServer, token: string) {
  server.registerTool(
    "preview_order",
    {
      title: "Preview order",
      description:
        "Validate the cart and return an order preview with a confirmationId (valid for a few minutes, single use). " +
        "Show the user items, total, ETA and delivery address, then WAIT for an explicit yes. " +
        "Any cart change invalidates the confirmationId: preview again. Does not place the order.",
      inputSchema: {},
      outputSchema: previewOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async () => run(() => api<PreviewOutput>(token, "POST", "/orders/preview")),
  );
}