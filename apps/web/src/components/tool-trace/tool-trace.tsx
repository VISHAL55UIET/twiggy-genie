"use client";

import { parseToolOutput, type ToolPartInfo } from "@/lib/agent/tool-parts";

const LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading menu",
  add_to_cart: "Adding to cart",
  update_cart_item: "Updating cart",
  clear_cart: "Clearing cart",
  view_cart: "Checking cart",
  preview_order: "Preparing order preview",
  place_order: "Placing order",
  track_order: "Tracking order",
  cancel_order: "Cancelling order",
};

function summarize(name: string, d: any): string | null {
  if (!d) return null;
  switch (name) {
    case "search_restaurants":
      return `${d.count} restaurants match`;
    case "get_menu":
      return `${d.dishes?.length ?? 0} dishes shown, ${d.hiddenByProfile ?? 0} hidden by your profile`;
    case "add_to_cart":
    case "update_cart_item":
    case "clear_cart":
    case "view_cart":
      return `${d.itemCount} items · ₹${d.total}`;
    case "preview_order":
      return `Preview ready · ₹${d.total} · ETA ${d.etaMinutes} min`;
    case "place_order":
    case "track_order":
    case "cancel_order":
      return `Order ${String(d.status).toLowerCase()} · ₹${d.total}`;
    default:
      return null;
  }
}

export function ToolTrace({ info }: { info: ToolPartInfo }) {
  const running = info.state === "input-streaming" || info.state === "input-available";
  const out = info.state === "output-available" || info.state === "output-error" ? parseToolOutput(info.output, info.errorText) : null;
  const failed = out?.isError ?? false;
  const errCode = failed ? ((out?.data as any)?.error ?? "ERROR") : null;
  const summary = failed ? `${errCode}: ${(out?.data as any)?.message ?? out?.text ?? ""}` : out ? summarize(info.name, out.data) : null;

  return (
    <details className={`trace ${failed ? "failed" : running ? "running" : "done"}`}>
      <summary>
        <span className="dot">{running ? "…" : failed ? "✗" : "✓"}</span>
        <b>{LABELS[info.name] ?? info.name}</b>
        {summary && <span className="muted"> · {summary}</span>}
      </summary>
      <pre>{JSON.stringify({ input: info.input, output: out?.data ?? out?.text }, null, 2)}</pre>
    </details>
  );
}