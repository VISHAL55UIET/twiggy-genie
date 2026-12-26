import type { UIMessage } from "ai";
import { checkPlaceOrder } from "./confirm-gate";

/** place_order ko wrap karta hai: user ke explicit yes ke bina model isse chala hi nahi sakta (prompt pe bharosa nahi). */
export function guardTools<T extends Record<string, any>>(tools: T, messages: UIMessage[]): T {
  const original = tools.place_order;
  if (!original?.execute) return tools;
  return {
    ...tools,
    place_order: {
      ...original,
      execute: async (input: any, options: any) => {
        const decision = checkPlaceOrder(messages, input ?? {});
        if (!decision.allowed) {
          return {
            isError: true,
            content: [
              { type: "text", text: JSON.stringify({ error: "USER_CONFIRMATION_REQUIRED", message: decision.reason }) },
            ],
          };
        }
        return original.execute(input, options);
      },
    },
  };
}