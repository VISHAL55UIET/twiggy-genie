"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { parseToolOutput, toolPartInfo, type AnyPart } from "@twiggy/agent";
import { CartPanel } from "../cart-panel/cart-panel";
import { ToolTrace } from "../tool-trace/tool-trace";
import { ThemeToggle } from "../ui/theme-toggle";
import { GroupOrderPanel } from "../group-order/group-order-panel";
import { DefaultChatTransport, type UIMessage } from "ai";
import remarkGfm from "remark-gfm";
import { useVoice } from "./use-voice";
import { getTimeContext } from "@/lib/context-suggestions";

const transport = new DefaultChatTransport({ api: "/api/chat" });

const MAX_THREADS = 25;
const MAX_SAVED = 60;
const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "clear_cart", "view_cart", "preview_order", "place_order"]);
const ORDER_STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

interface SavedThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: UIMessage[];
}

interface OrderSummary {
  id: string;
  restaurantName?: string;
  status: string;
  total: number;
  etaMinutes?: number;
  createdAt?: string;
}

interface PendingPreview {
  confirmationId: string;
  restaurantName?: string;
  total: number;
  etaMinutes?: number;
  address?: string;
  requiresHighValueConfirmation: boolean;
}

interface Props {
  user: { id: string; name: string; diet: string; allergens: string[]; city: string | null; budget: number };
}

const isComplete = (m: UIMessage) =>
  m.parts.every((p) => {
    const i = toolPartInfo(p as AnyPart);
    return !i || i.state === "output-available" || i.state === "output-error";
  });

function deriveTitle(msgs: UIMessage[]): string {
  const firstUser = msgs.find((m) => m.role === "user");
  const textPart = firstUser?.parts.find((p) => p.type === "text");
  const raw = textPart && "text" in textPart ? textPart.text.trim() : "";
  if (!raw) return "New conversation";
  return raw.length > 36 ? `${raw.slice(0, 36)}…` : raw;
}

function orderStatusClass(status: string): string {
  switch (status.toUpperCase()) {
    case "ACCEPTED":
      return "st-accepted";
    case "PREPARING":
      return "st-preparing";
    case "OUT_FOR_DELIVERY":
      return "st-delivery";
    case "DELIVERED":
      return "st-delivered";
    case "CANCELLED":
      return "st-cancelled";
    default:
      return "st-placed";
  }
}

function stepIndex(status: string): number {
  const idx = ORDER_STEPS.indexOf(status.toUpperCase() as (typeof ORDER_STEPS)[number]);
  return idx === -1 ? 0 : idx;
}

export function ChatView({ user }: Props) {
  const router = useRouter();
  const { messages, setMessages, sendMessage, status, error, stop } = useChat({ transport });

  const threadsKey = `twiggy-threads:${user.id}`;
  const ordersKey = `twiggy-orders:${user.id}`;

  const [threads, setThreads] = useState<SavedThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(() => `t-${Date.now()}`);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<"cart" | "orders">("cart");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [highValueAck, setHighValueAck] = useState(false);
  const [dismissedPreviewId, setDismissedPreviewId] = useState<string | null>(null);
  const [contextLabel, setContextLabel] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>(() => getTimeContext(new Date(), user.city).suggestions);

  const busy = status === "submitted" || status === "streaming";
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const q = user.city ? `?city=${encodeURIComponent(user.city)}` : "";
    fetch(`/api/context${q}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions);
        }
        if (data.label) setContextLabel(data.label);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [user.city]);

  useEffect(() => {
    try {
      const rawThreads = localStorage.getItem(threadsKey);
      if (rawThreads) {
        const parsed = JSON.parse(rawThreads) as SavedThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId(parsed[0].id);
          setMessages(parsed[0].messages.filter(isComplete));
        }
      }
      const rawOrders = localStorage.getItem(ordersKey);
      if (rawOrders) {
        const parsedOrders = JSON.parse(rawOrders) as OrderSummary[];
        if (Array.isArray(parsedOrders)) setOrders(parsedOrders);
      }
    } catch {}
    setHydrated(true);
  }, [threadsKey, ordersKey, setMessages]);

  const pendingPreview = useMemo<PendingPreview | null>(() => {
    let latestPreview: PendingPreview | null = null;
    let placedAfterPreview = false;

    for (const m of messages) {
      for (const p of m.parts) {
        const info = toolPartInfo(p as AnyPart);
        if (!info || info.state !== "output-available") continue;
        const parsed = parseToolOutput(info.output, info.errorText);
        const d = parsed?.data as any;
        if (info.name === "preview_order" && d?.confirmationId) {
          latestPreview = {
            confirmationId: String(d.confirmationId),
            restaurantName: d.restaurantName ?? d.restaurant?.name,
            total: Number(d.total ?? 0),
            etaMinutes: d.etaMinutes,
            address: d.address ?? d.deliveryAddress,
            requiresHighValueConfirmation: Boolean(d.requiresHighValueConfirmation || Number(d.total ?? 0) > 2000),
          };
          placedAfterPreview = false;
        }
        if (info.name === "place_order" && !parsed?.isError) {
          placedAfterPreview = true;
        }
        if (info.name === "add_to_cart" || info.name === "update_cart_item" || info.name === "clear_cart") {
          placedAfterPreview = true;
        }
      }
    }

    if (!latestPreview || placedAfterPreview) return null;
    if (dismissedPreviewId === latestPreview.confirmationId) return null;
    return latestPreview;
  }, [messages, dismissedPreviewId]);

  useEffect(() => {
    setHighValueAck(false);
  }, [pendingPreview?.confirmationId]);

  useEffect(() => {
    if (!hydrated || status !== "ready") return;
    const cleanMessages = messages.filter(isComplete).slice(-MAX_SAVED);

    const extractedOrders: OrderSummary[] = [];
    for (const m of cleanMessages) {
      for (const p of m.parts) {
        const info = toolPartInfo(p as AnyPart);
        if (!info || (info.state !== "output-available" && info.state !== "output-error")) continue;
        if (info.name === "place_order" || info.name === "track_order" || info.name === "cancel_order") {
          const parsed = parseToolOutput(info.output, info.errorText);
          const d = parsed?.data as any;
          if (d?.id || d?.orderId) {
            extractedOrders.push({
              id: String(d.id ?? d.orderId),
              restaurantName: d.restaurantName ?? d.restaurant?.name,
              status: String(d.status ?? "PLACED"),
              total: Number(d.total ?? 0),
              etaMinutes: d.etaMinutes,
              createdAt: d.createdAt,
            });
          }
        }
      }
    }

    if (extractedOrders.length > 0) {
      setOrders((prev) => {
        const map = new Map<string, OrderSummary>();
        for (const o of prev) map.set(o.id, o);
        for (const o of extractedOrders) map.set(o.id, { ...map.get(o.id), ...o });
        const next = Array.from(map.values()).slice(0, 30);
        try {
          localStorage.setItem(ordersKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    if (cleanMessages.length === 0) return;

    setThreads((prev) => {
      const existing = prev.find((t) => t.id === activeThreadId);
      const nextThread: SavedThread = {
        id: activeThreadId,
        title: existing?.title && existing.title !== "New conversation" ? existing.title : deriveTitle(cleanMessages),
        updatedAt: Date.now(),
        messages: cleanMessages,
      };
      const merged = [nextThread, ...prev.filter((t) => t.id !== activeThreadId)].slice(0, MAX_THREADS);
      try {
        localStorage.setItem(threadsKey, JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }, [messages, status, hydrated, activeThreadId, threadsKey, ordersKey]);

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    fetch("/api/orders", { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.orders;
        if (Array.isArray(list) && list.length > 0) {
          setOrders(list);
          try {
            localStorage.setItem(ordersKey, JSON.stringify(list.slice(0, 30)));
          } catch {}
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hydrated, ordersKey, messages.length]);

  function startNewChat() {
    if (busy) return;
    const nextId = `t-${Date.now()}`;
    setActiveThreadId(nextId);
    setMessages([]);
    setHistoryOpen(false);
    setDismissedPreviewId(null);
  }

  function openThread(thread: SavedThread) {
    if (busy) return;
    setActiveThreadId(thread.id);
    setMessages(thread.messages.filter(isComplete));
    setHistoryOpen(false);
  }

  const finishedCartTools = useMemo(
    () =>
      messages.flatMap((m) => m.parts).filter((p) => {
        const i = toolPartInfo(p as AnyPart);
        return i && CART_TOOLS.has(i.name) && (i.state === "output-available" || i.state === "output-error");
      }).length,
    [messages],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: status === "streaming" ? "auto" : "smooth" });
  }, [messages.length, status]);

  function submit(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setInputValue("");
  }

  const { supported, listening, speakEnabled, setSpeakEnabled, toggleListen, speak } = useVoice(
    (transcript) => {
      setInputValue(transcript);
      submit(transcript);
    },
  );

  const lastSpokenIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!speakEnabled || status !== "ready") return;
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    if (!lastAssistant || lastSpokenIdRef.current === lastAssistant.id) return;
    const text = lastAssistant.parts
      .filter((p) => p.type === "text" && "text" in p)
      .map((p: any) => p.text)
      .join(" ");
    if (text) {
      lastSpokenIdRef.current = lastAssistant.id;
      speak(text);
    }
  }, [messages, status, speakEnabled, speak]);

  function confirmPreviewOrder() {
    if (!pendingPreview || busy) return;
    if (pendingPreview.requiresHighValueConfirmation && !highValueAck) return;
    sendMessage({
      text: `yes, confirm order with confirmationId ${pendingPreview.confirmationId}`,
    });
    setDismissedPreviewId(pendingPreview.confirmationId);
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const lastUserText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "user") {
        const t = m.parts.find((p) => p.type === "text");
        if (t && "text" in t && t.text) return t.text;
      }
    }
    return null;
  }, [messages]);

  return (
    <div className={`shell ${mobileCartOpen ? "cart-open" : ""}`}>
      <section className="chat">
        <header className="topbar">
          <div className="brand-meta">
            <span className="brand-badge">TG</span>
            <div className="meta-copy">
              <b>Twiggy Genie</b>
              <div className="meta-pills">
                <span>{user.name}</span>
                <span>{user.diet}</span>
                {user.allergens.length > 0 && <span>no {user.allergens.join(", ")}</span>}
                <span>{user.city ?? "no city"}</span>
                {user.budget > 0 && <span>₹{user.budget}</span>}
                {contextLabel && <span>{contextLabel}</span>}
              </div>
            </div>
          </div>

          <div className="actions">
            <ThemeToggle />
            <button type="button" className="ghost mobile-only" onClick={() => setMobileCartOpen((v) => !v)}>
              {mobileCartOpen ? "Hide cart" : "Cart"}
            </button>
            <button type="button" className="ghost" onClick={() => setHistoryOpen((v) => !v)} disabled={busy}>
              History ({threads.length})
            </button>
            <button type="button" className="btn-new-chat" onClick={startNewChat} disabled={busy || messages.length === 0}>
              New chat
            </button>
            <button type="button" className="btn-logout" onClick={logout} disabled={loggingOut}>
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </div>
        </header>

        {historyOpen && (
          <div className="history-drawer">
            <div className="history-head">
              <b>Saved chats</b>
              <button type="button" className="ghost" onClick={() => setHistoryOpen(false)}>Close</button>
            </div>
            {threads.length === 0 ? (
              <p className="muted small">No saved conversations yet.</p>
            ) : (
              <div className="history-list">
                {threads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`history-item ${t.id === activeThreadId ? "active" : ""}`}
                    onClick={() => openThread(t)}
                  >
                    <span>{t.title}</span>
                    <span className="muted small">{t.messages.length} msgs</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <div className="empty-tag">MCP Commerce Agent</div>
              <h2>What are you craving?</h2>
              <p className="muted">
                Diet rules, allergens, and order previews are enforced automatically on every tool call.
              </p>
              <div className="chips">
                {suggestions.map((s) => (
                  <button key={s} type="button" className="chip" disabled={busy} onClick={() => submit(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              {m.parts.map((part, i) => {
                if (part.type === "text") {
                  if (!part.text) return null;
                  return m.role === "user" ? (
                    <div key={i} className="bubble">{part.text}</div>
                  ) : (
                    <div key={i} className="bubble md">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          table: ({ children }) => (
                            <div className="table-wrap">
                              <table className="dish-table">{children}</table>
                            </div>
                          ),
                          tbody: ({ children }) => <tbody className="dish-list">{children}</tbody>,
                          td: ({ children }) => <td>{children}</td>,
                        }}
                      >
                        {part.text}
                      </ReactMarkdown>
                    </div>
                  );
                }
                const info = toolPartInfo(part as AnyPart);
                return info ? <ToolTrace key={i} info={info} /> : null;
              })}
            </div>
          ))}

          {pendingPreview && !busy && (
            <div className="preview-gate" role="region" aria-label="Order confirmation">
              <div className="preview-head">
                <b>Preview ready · Confirmation required</b>
                <span className="muted small">
                  ₹{pendingPreview.total}
                  {pendingPreview.etaMinutes ? ` · ${pendingPreview.etaMinutes} min` : ""}
                </span>
              </div>
              <div className="muted small">
                {pendingPreview.restaurantName ? `${pendingPreview.restaurantName} · ` : ""}
                ID: {pendingPreview.confirmationId.slice(0, 10)}…
              </div>
              {pendingPreview.requiresHighValueConfirmation && (
                <label className="warn small" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={highValueAck}
                    onChange={(e) => setHighValueAck(e.target.checked)}
                  />
                  Order is above ₹2,000 — I re-confirm placing this order.
                </label>
              )}
              <div className="actions" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  disabled={pendingPreview.requiresHighValueConfirmation && !highValueAck}
                  onClick={confirmPreviewOrder}
                >
                  Yes, place order
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setDismissedPreviewId(pendingPreview.confirmationId)}
                >
                  Keep editing
                </button>
              </div>
            </div>
          )}

          {status === "submitted" && (
            <div className="msg assistant">
              <div className="bubble muted typing">Genie is thinking…</div>
            </div>
          )}

          {error && (
            <div className="error-banner" role="alert">
              <span>Something went wrong. Please try again.</span>
              {lastUserText && !busy && (
                <button type="button" className="ghost" onClick={() => submit(lastUserText)}>
                  Retry
                </button>
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            submit(inputValue);
          }}
        >
          <input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask for food, edit your cart, or say yes to confirm…"
            disabled={busy}
            autoFocus
          />
          {supported && (
            <button
              type="button"
              className={`ghost ${listening ? "mic-active" : ""}`}
              onClick={toggleListen}
              disabled={busy}
              title="Voice order (Hinglish / English)"
            >
              {listening ? "Listening…" : "🎤"}
            </button>
          )}
          <button
            type="button"
            className={`ghost ${speakEnabled ? "tts-active" : ""}`}
            onClick={() => {
              if (speakEnabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
              setSpeakEnabled((v) => !v);
            }}
            title={speakEnabled ? "Voice reply ON" : "Voice reply OFF"}
          >
            {speakEnabled ? "🔊" : "🔇"}
          </button>
          {busy ? (
            <button type="button" className="ghost stop-btn" onClick={() => stop()}>
              Stop
            </button>
          ) : (
            <button type="submit" className="send-btn" disabled={!inputValue.trim()}>
              Send
            </button>
          )}
        </form>
      </section>

      <aside className="cart">
        <div className="panel-tabs">
          <button
            type="button"
            className={panelTab === "cart" ? "tab active" : "tab"}
            onClick={() => setPanelTab("cart")}
          >
            Cart
          </button>
          <button
            type="button"
            className={panelTab === "orders" ? "tab active" : "tab"}
            onClick={() => setPanelTab("orders")}
          >
            Orders ({orders.length})
          </button>
        </div>

        {panelTab === "cart" ? (
          <>
            <CartPanel refreshKey={`${finishedCartTools}-${status}`} />
            <GroupOrderPanel
              userId={user.id}
              busy={busy}
              onImported={() => submit("Show my cart and preview the order")}
            />
          </>
        ) : orders.length === 0 ? (
          <p className="muted small">No orders placed yet.</p>
        ) : (
          <div className="orders-list">
            {orders.map((o) => {
              const sClass = orderStatusClass(o.status);
              const activeIdx = stepIndex(o.status);
              const isCancelled = o.status.toUpperCase() === "CANCELLED";
              const isDelivered = o.status.toUpperCase() === "DELIVERED";

              return (
                <div key={o.id} className={`order-card ${sClass}`}>
                  <div className="order-top">
                    <b>{o.restaurantName ?? "Order"}</b>
                    <span className={`order-status ${sClass}`}>{o.status}</span>
                  </div>

                  <div className="order-meta">
                    <span className="order-id" title={o.id}>#{o.id.slice(0, 8)}</span>
                    <span className="order-total">₹{o.total}</span>
                    {o.etaMinutes ? <span className="order-eta">{o.etaMinutes}m</span> : null}
                  </div>

                  {!isCancelled && (
                    <div className="order-steps" aria-label={`Order progress: ${o.status}`}>
                      {ORDER_STEPS.map((step, idx) => (
                        <span
                          key={step}
                          className={`order-step ${idx <= activeIdx ? "done" : ""}`}
                          title={step}
                        />
                      ))}
                    </div>
                  )}

                  <div className="order-actions">
                    <button
                      type="button"
                      className="btn-track"
                      disabled={busy}
                      onClick={() => submit(`track order ${o.id}`)}
                    >
                      Track
                    </button>
                    {!isCancelled && !isDelivered && (
                      <button
                        type="button"
                        className="btn-cancel-order"
                        disabled={busy}
                        onClick={() => submit(`cancel order ${o.id}`)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}