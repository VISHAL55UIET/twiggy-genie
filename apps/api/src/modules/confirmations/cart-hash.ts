import { createHash } from "node:crypto";

export interface HashLine {
  dishId: string;
  quantity: number;
  unitPrice: number;
}

// Confirmation id is hash se bandhi hoti hai: cart, price ya address badla toh id invalid.
export function computeCartHash(restaurantId: string, lines: HashLine[], address: string): string {
  const canon = lines
    .map((l) => `${l.dishId}:${l.quantity}:${l.unitPrice}`)
    .sort()
    .join("|");
  return createHash("sha256").update(`${restaurantId}#${canon}#${address}`).digest("hex");
}