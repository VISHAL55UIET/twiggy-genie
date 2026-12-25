import { describe, expect, it } from "vitest";
import { computeCartHash } from "../../src/modules/confirmations/cart-hash.js";

const lines = [
  { dishId: "D1", quantity: 2, unitPrice: 100 },
  { dishId: "D2", quantity: 1, unitPrice: 50 },
];

describe("cart hash", () => {
  it("is order independent", () => {
    expect(computeCartHash("R1", lines, "addr")).toBe(computeCartHash("R1", [...lines].reverse(), "addr"));
  });
  it("changes when quantity, price or address changes", () => {
    const base = computeCartHash("R1", lines, "addr");
    expect(computeCartHash("R1", [{ ...lines[0]!, quantity: 3 }, lines[1]!], "addr")).not.toBe(base);
    expect(computeCartHash("R1", [{ ...lines[0]!, unitPrice: 101 }, lines[1]!], "addr")).not.toBe(base);
    expect(computeCartHash("R1", lines, "other")).not.toBe(base);
  });
});