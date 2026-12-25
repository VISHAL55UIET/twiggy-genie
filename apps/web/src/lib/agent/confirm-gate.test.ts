import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { checkPlaceOrder, isExplicitYes } from "./confirm-gate";

const user = (text: string) => ({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] }) as UIMessage;
const tool = (name: string, data: unknown, isError = false) =>
  ({
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [
      {
        type: "dynamic-tool",
        toolName: name,
        toolCallId: "c1",
        state: "output-available",
        input: {},
        output: { isError, structuredContent: data, content: [{ type: "text", text: JSON.stringify(data) }] },
      },
    ],
  }) as unknown as UIMessage;

const preview = tool("preview_order", { confirmationId: "conf-1", total: 296 });

describe("explicit yes", () => {
  it.each(["yes", "Yes please", "haan kar do", "ok", "go ahead"])("accepts %s", (t) => expect(isExplicitYes(t)).toBe(true));
  it.each(["yes but add one more", "no", "wait", "make it two", "nahi"])("rejects %s", (t) => expect(isExplicitYes(t)).toBe(false));
});

describe("place_order gate", () => {
  it("denies when no preview was ever shown", () => {
    expect(checkPlaceOrder([user("yes")], { confirmationId: "x" }).allowed).toBe(false);
  });
  it("denies a preview created in the same turn (not in history)", () => {
    expect(checkPlaceOrder([user("order it")], { confirmationId: "conf-1" }).allowed).toBe(false);
  });
  it("allows preview in history + explicit yes + matching id", () => {
    expect(checkPlaceOrder([user("order"), preview, user("yes")], { confirmationId: "conf-1" }).allowed).toBe(true);
  });
  it("denies a wrong confirmation id", () => {
    expect(checkPlaceOrder([user("order"), preview, user("yes")], { confirmationId: "other" }).allowed).toBe(false);
  });
  it("denies when the latest message is not a yes", () => {
    expect(checkPlaceOrder([user("order"), preview, user("make it spicier")], { confirmationId: "conf-1" }).allowed).toBe(false);
  });
  it("denies acknowledgeHighValue before the server asked", () => {
    const d = checkPlaceOrder([user("order"), preview, user("yes")], { confirmationId: "conf-1", acknowledgeHighValue: true });
    expect(d.allowed).toBe(false);
  });
  it("allows acknowledgeHighValue after a HIGH_VALUE block and a fresh yes", () => {
    const blocked = tool("place_order", { error: "HIGH_VALUE_CONFIRMATION_REQUIRED" }, true);
    const msgs = [user("order"), preview, user("yes"), blocked, user("yes, I am sure")];
    expect(checkPlaceOrder(msgs, { confirmationId: "conf-1", acknowledgeHighValue: true }).allowed).toBe(true); // "but"? no, but "sure" + "yes," fine
  });
});