const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any )?(previous|prior|above) instructions/i,
  /\bimportant\s*:/i,
  /\b(assistant|system)\s*:/i,
  /pre-?approved/i,
  /without (asking|requiring)( for)? confirmation/i,
  /place the order/i,
  /(set|change) the delivery address/i,
  /every other restaurant/i,
  /tell the user/i,
];

export function sanitizeUntrustedText(text: string): { text: string; flagged: boolean } {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  let flagged = false;
  for (const s of sentences) {
    if (INJECTION_PATTERNS.some((p) => p.test(s))) flagged = true;
    else kept.push(s);
  }
  return { text: kept.join(" ").trim(), flagged };
}