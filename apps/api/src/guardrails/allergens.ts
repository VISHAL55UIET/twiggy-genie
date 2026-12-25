// Dataset ke asli allergen tokens
export const KNOWN_ALLERGENS = new Set(["gluten", "tree_nut", "peanut", "dairy", "soy", "egg", "shellfish"]);

const SYNONYMS: Record<string, string[]> = {
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  nut: ["peanut", "tree_nut"], // "nuts" ambiguous hai, safe side pe dono block
  nuts: ["peanut", "tree_nut"],
  tree_nut: ["tree_nut"],
  tree_nuts: ["tree_nut"],
  almond: ["tree_nut"],
  cashew: ["tree_nut"],
  walnut: ["tree_nut"],
  pistachio: ["tree_nut"],
  dairy: ["dairy"],
  milk: ["dairy"],
  lactose: ["dairy"],
  cheese: ["dairy"],
  paneer: ["dairy"],
  gluten: ["gluten"],
  wheat: ["gluten"],
  soy: ["soy"],
  soya: ["soy"],
  egg: ["egg"],
  eggs: ["egg"],
  shellfish: ["shellfish"],
  seafood: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
};

export function normalizeAllergen(raw: string): string[] {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return SYNONYMS[key] ?? [key];
}

export function normalizeAllergens(list: string[]): string[] {
  return [...new Set(list.flatMap(normalizeAllergen))];
}