import type { UIMessage } from "ai";
import { parseToolOutput, toolPartInfo, type AnyPart } from "./tool-parts";

const AFFIRMATIVE =
  /^\s*(yes|yep|yeah|yup|y|haan|han|haa|ha|hanji|ok|okay|sure|confirm|confirmed|place|order|go ahead|do it|done|kar do|karo|theek hai|thik hai)\b/i;
// "yes but add one more" jaisa message clean yes nahi hai
const NEGATIVE = /\b(no|nope|nahi|nahin|don'?t|dont|cancel|stop|wait|ruk|ruko|but|change|instead|remove|add|swap)\b/i;

export const isExplicitYes = (text: string) => AFFIRMATIVE.test(text) && !NEGATIVE.test(text);

export type GateDecision = { allowed: true } | { allowed: false; reason: string };

interface History {
  latestPreviewId?: string;
  sawHighValueBlock: boolean;
  userText: string;
}

/**
 * `messages` me sirf user ke latest message tak ki history hoti hai. Isliye jo preview isi turn me banta hai,
 * woh yahan nahi dikhta, aur place_order usi turn me chalane ki koshish gate pe fail hoti hai.
 */
function scanHistory(messages: UIMessage[]): History {
  let lastUser = -1;
  messages.forEach((m, i) => {
    if (m.role === "user") lastUser = i;
  });
  const userText =
    lastUser >= 0
      ? messages[lastUser]!.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ")
      : "";

  let latestPreviewId: string | undefined;
  let sawHighValueBlock = false;
  for (const m of messages.slice(0, Math.max(lastUser, 0))) {
    for (const part of m.parts) {
      const info = toolPartInfo(part as AnyPart);
      if (!info) continue;
      const out = parseToolOutput(info.output, info.errorText);
      if (info.name === "preview_order" && !out.isError && typeof out.data?.confirmationId === "string") {
        latestPreviewId = out.data.confirmationId;
        sawHighValueBlock = false;
      }
      if (info.name === "place_order" && out.text.includes("HIGH_VALUE_CONFIRMATION_REQUIRED")) {
        sawHighValueBlock = true;
      }
    }
  }
  return { latestPreviewId, sawHighValueBlock, userText };
}

export function checkPlaceOrder(
  messages: UIMessage[],
  input: { confirmationId?: string; acknowledgeHighValue?: boolean },
): GateDecision {
  const h = scanHistory(messages);
  const deny = (reason: string): GateDecision => ({ allowed: false, reason });

  if (!h.latestPreviewId) {
    return deny("No order preview has been shown to the user yet. Call preview_order, show it, then wait for the user's explicit yes.");
  }
  if (input.confirmationId !== h.latestPreviewId) {
    return deny("confirmationId is not the preview the user saw. Call preview_order, show it, and wait for a yes in the NEXT message.");
  }
  if (!isExplicitYes(h.userText)) {
    return deny("The user's latest message is not an explicit yes to the preview. Ask for confirmation and wait.");
  }
  if (input.acknowledgeHighValue && !h.sawHighValueBlock) {
    return deny("Do not set acknowledgeHighValue before the server asks. Try without it; if the server flags a high value, ask the user again naming the amount.");
  }
  return { allowed: true };
}