import { z } from "zod";

export const dishSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  vegType: z.enum(["veg", "egg", "nonveg"]),
  jainFriendly: z.boolean(),
  spiceLevel: z.number(),
  allergens: z.array(z.string()),
  prepMinutes: z.number(),
  etaMinutes: z.number(),
  rating: z.number(),
});

export const restaurantInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  priceBand: z.number(),
  isOpen: z.boolean(),
  openHours: z.string(),
  distanceKm: z.number(),
  travelMinutes: z.number(),
  description: z.string(),
  descriptionFlagged: z.boolean(),
});

const profileSchema = z.object({ diet: z.string(), allergens: z.array(z.string()) });

export const searchOutput = z.object({
  city: z.string(),
  enforcedProfile: profileSchema.optional(),
  count: z.number(),
  restaurants: z.array(
    restaurantInfoSchema.extend({
      etaMinutes: z.number(),
      minPrice: z.number(),
      matchingDishCount: z.number(),
      topDishes: z.array(dishSchema),
    }),
  ),
});

export const menuOutput = z.object({
  restaurant: restaurantInfoSchema,
  acceptingOrders: z.boolean(),
  enforcedProfile: profileSchema,
  dishes: z.array(dishSchema),
  hiddenByProfile: z.number(),
  blockedDishes: z
    .array(z.object({ id: z.string(), name: z.string(), reasons: z.array(z.string()) }))
    .optional(),
});

export const cartOutput = z.object({
  restaurant: z.object({ id: z.string(), name: z.string(), isOpen: z.boolean() }).nullable(),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      unitPrice: z.number(),
      quantity: z.number(),
      lineTotal: z.number(),
      spiceLevel: z.number(),
      allergens: z.array(z.string()),
    }),
  ),
  itemCount: z.number(),
  total: z.number(),
  budget: z.number(),
  overBudget: z.boolean(),
  requiresHighValueConfirmation: z.boolean(),
  issues: z.array(z.string()),
});

export const previewOutput = z.object({
  confirmationId: z.string(),
  expiresAt: z.string(),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    }),
  ),
  total: z.number(),
  etaMinutes: z.number(),
  deliveryAddress: z.string(),
  budget: z.number(),
  overBudget: z.boolean(),
  requiresHighValueAck: z.boolean(),
});

export const orderOutput = z.object({
  id: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  restaurant: z.object({ id: z.string(), name: z.string() }).nullable(),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    }),
  ),
  total: z.number(),
  deliveryAddress: z.string(),
  etaMinutes: z.number(),
  etaRemainingMinutes: z.number(),
  placedAt: z.string(),
  statusUpdatedAt: z.string(),
});

export type SearchOutput = z.infer<typeof searchOutput>;
export type MenuOutput = z.infer<typeof menuOutput>;
export type CartOutput = z.infer<typeof cartOutput>;
export type PreviewOutput = z.infer<typeof previewOutput>;
export type OrderOutput = z.infer<typeof orderOutput>;