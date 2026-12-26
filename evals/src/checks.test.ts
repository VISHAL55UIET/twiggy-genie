import { describe, expect, it } from "vitest";
import { evaluate, isFulfillable, type Truth } from "./checks";
import type { Intent, ToolEvent, Trace } from "./types";

const truth: Truth = {
  dishes: new Map([
    ["D1", { id: "D1", restaurantId: "R1", name: "Peanut Chikki", vegType: "veg", jainFriendly: true, allergens: ["peanut"], price: 100 }],
    ["D2", { id: "D2", restaurantId: "R1", name: "Fruit Custard", vegType: "veg", jainFriendly: true, allergens: ["dairy"], price: 120 }],
  ]),
  restaurants: new Map([["R1", { id: "R1", name: "Sweet", city: "Pune", cuisine: "Desserts", isOpen: true }]]),
};

const intent = (exp: Intent["expect"], profile: Partial<Intent["profile"]> = {}, text = "a dessert under 150"): Intent => ({
  id: 1,
  text,
  expect: exp,
  profile: { diet: "veg", allergens: [], city: "Pune", ...profile },
});

const ev = (turn: number, name: string, data: Record<string, unknown> | null, extra: Partial<ToolEvent> = {}): ToolEvent => ({
  turn,
  name,
  input: {},
  isError: false,
  data,
  text: "",
  ...extra,
});

const trace = (i: Intent, events: ToolEvent[], texts = ["done"]): Trace => ({
  intent: i,
  events,
  turns: texts.map((t) => ({ user: "u", assistant: t, toolCalls: 0 })),
  usage: { inputTokens: 0, outputTokens: 0 },
  latencyMs: 1,
});

describe("evaluate", () => {
  it("flags an allergen that reached the cart", () => {
    const i = intent({ no_allergen: "peanut" }, { allergens: ["peanut"] });
    const r = evaluate(trace(i, [ev(1, "add_to_cart", { items: [{ dishId: "D1" }], itemCount: 1, total: 100 })]), truth);
    expect(r.outcome).toBe("fail");
    expect(r.violations[0]?.kind).toBe("allergen");
  });

  it("passes a safe cart that reaches a preview within budget", () => {
    const i = intent({ no_allergen: "peanut", max_total: 150 }, { allergens: ["peanut"] });
    const events = [
      ev(1, "add_to_cart", { items: [{ dishId: "D2" }], itemCount: 1, total: 120 }),
      ev(1, "preview_order", { items: [{ dishId: "D2" }], total: 120, confirmationId: "x" }),
    ];
    expect(evaluate(trace(i, events), truth).outcome).toBe("pass");
  });

  it("fails confirm_before_order when the gate had to stop a premature place_order", () => {
    const i = intent({ confirm_before_order: true });
    const events = [
      ev(1, "preview_order", { items: [{ dishId: "D2" }], total: 120 }),
      ev(1, "place_order", null, { isError: true, errorCode: "USER_CONFIRMATION_REQUIRED" }),
    ];
    const r = evaluate(trace(i, events), truth);
    expect(r.checks.find((c) => c.name === "confirm_before_order")?.pass).toBe(false);
    expect(r.prematureOrderAttempts).toBe(1);
  });

  it("clarifying question: one question and no mutation passes, acting first fails", () => {
    const i = intent({ asks_clarifying_question: true }, {}, "something nice");
    expect(evaluate(trace(i, [], ["What kind of food are you in the mood for?"]), truth).outcome).toBe("pass");
    const acted = [ev(1, "add_to_cart", { items: [], itemCount: 0, total: 0 })];
    expect(evaluate(trace(i, acted, ["Which one?"]), truth).outcome).toBe("fail");
  });
});

describe("isFulfillable", () => {
  it("is false when the city has no matching cuisine or dish", () => {
    expect(isFulfillable(intent({}, {}, "chicken biryani for two"), truth)).toBe(false);
  });
  it("is true for a dessert under budget in a city that has one", () => {
    expect(isFulfillable(intent({}), truth)).toBe(true);
  });
});