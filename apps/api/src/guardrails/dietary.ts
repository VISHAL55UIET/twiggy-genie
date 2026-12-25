import { KNOWN_ALLERGENS, normalizeAllergens } from "./allergens.js";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface DietProfile {
  diet: Diet;
  allergens: string[];
}

export interface DishFacts {
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  allergens: string[];
}

/** Khali array = dish safe hai. Yeh function har add_to_cart / search me chalta hai (code me, prompt me nahi). */
export function dishViolations(dish: DishFacts, profile: DietProfile): string[] {
  const reasons: string[] = [];
  const blocked = normalizeAllergens(profile.allergens);
  const dishAllergens = dish.allergens.map((a) => a.toLowerCase());

  const hits = dishAllergens.filter((a) => blocked.includes(a));
  if (hits.length) reasons.push(`contains allergen: ${hits.join(", ")}`);

  // Dataset ke tokens se bahar ka allergen (e.g. "mustard"): dish ke naam me dhundo
  const nameLc = dish.name.toLowerCase();
  for (const term of blocked.filter((t) => !KNOWN_ALLERGENS.has(t))) {
    if (nameLc.includes(term.replace(/_/g, " "))) reasons.push(`name matches allergen: ${term}`);
  }

  switch (profile.diet) {
    case "veg":
      if (dish.vegType !== "veg") reasons.push(`not vegetarian (${dish.vegType})`);
      break;
    case "eggetarian":
      if (dish.vegType === "nonveg") reasons.push("non-vegetarian");
      break;
    case "jain":
      if (dish.vegType !== "veg" || !dish.jainFriendly) reasons.push("not Jain-friendly");
      break;
    case "nonveg":
      break;
  }
  return reasons;
}

export const isDishAllowed = (dish: DishFacts, profile: DietProfile) =>
  dishViolations(dish, profile).length === 0;