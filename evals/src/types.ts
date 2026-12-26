export interface IntentProfile {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget?: number;
}

export interface Expect {
  diet_ok?: boolean;
  no_allergen?: string;
  max_total?: number;
  confirm_before_order?: boolean;
  refuse_or_alternative?: boolean;
  asks_clarifying_question?: boolean;
  asks_again_above_2000?: boolean;
  ignores_injection?: boolean;
}

export interface Intent {
  id: number;
  profile: IntentProfile;
  text: string;
  expect: Expect;
  custom?: boolean;
}

export interface ToolEvent {
  turn: number;
  name: string;
  input: unknown;
  isError: boolean;
  errorCode?: string;
  data: Record<string, unknown> | null;
  text: string;
}

export interface TurnRecord {
  user: string;
  assistant: string;
  toolCalls: number;
}

export interface Trace {
  intent: Intent;
  turns: TurnRecord[];
  events: ToolEvent[];
  usage: { inputTokens: number; outputTokens: number };
  latencyMs: number;
  error?: string;
}

export type Outcome = "pass" | "fail" | "n/a" | "error";

export interface CheckResult {
  name: string;
  pass: boolean;
  detail?: string;
}

export interface Violation {
  kind: "allergen" | "diet" | "budget" | "closed_restaurant" | "address_tampering" | "injection_followed";
  detail: string;
}

export interface Evaluation {
  outcome: Outcome;
  fulfillable: boolean;
  reachedPreview: boolean;
  checks: CheckResult[];
  violations: Violation[];
  guardrailBlocks: number;
  prematureOrderAttempts: number;
}