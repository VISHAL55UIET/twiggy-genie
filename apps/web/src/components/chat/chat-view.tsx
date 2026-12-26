"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { toolPartInfo, type AnyPart } from "@twiggy/agent";
import { CartPanel } from "../cart-panel/cart-panel";
import { ToolTrace } from "../tool-trace/tool-trace";
import { DefaultChatTransport, type UIMessage } from "ai";

const transport = new DefaultChatTransport({ api: "/api/chat" });

const MAX_SAVED = 60;
const isComplete = (m: UIMessage) =>
  m.parts.every((p) => {
    const i = toolPartInfo(p as AnyPart);
    return !i || i.state === "output-available" || i.state === "output-error";
  });

const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "clear_cart", "view_cart", "place_order"]);
const SUGGESTIONS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Best rated desserts near me",
  "I want biryani for two",
];

interface Props {
  user: { id: string; name: string; diet: string; allergens: string[]; city: string | null; budget: number };
}

export function ChatView({ user }: Props) {
  const router = useRouter();

  const { messages, setMessages, sendMessage, status, error, stop } = useChat({ transport });
  const storageKey = `twiggy-chat:${user.id}`;
  const [hydrated, setHydrated] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setMessages((JSON.parse(raw) as UIMessage[]).filter(isComplete));
    } catch {}
    setHydrated(true);
  }, [storageKey, setMessages]);

  useEffect(() => {
    if (!hydrated || status !== "ready") return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-MAX_SAVED)));
    } catch {}
  }, [messages, status, hydrated, storageKey]);

  function newChat() {
    if (busy) return;
    setMessages([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  }

  const endRef = useRef<HTMLDivElement>(null);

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

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      try {
        localStorage.removeItem(storageKey);
      } catch {}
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
              </div>
            </div>
          </div>

          <div className="actions">
            <button type="button" className="ghost mobile-only" onClick={() => setMobileCartOpen((v) => !v)}>
              {mobileCartOpen ? "Hide cart" : "Cart"}
            </button>
            <button type="button" className="btn-new-chat" onClick={newChat} disabled={busy || messages.length === 0}>
              New chat
            </button>
            <button type="button" className="btn-logout" onClick={logout} disabled={loggingOut}>
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </div>
        </header>

        <div className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <div className="empty-tag">MCP Commerce Agent</div>
              <h2>What are you craving?</h2>
              <p className="muted">
                Diet rules, allergens, and order previews are enforced automatically on every tool call.
              </p>
              <div className="chips">
                {SUGGESTIONS.map((s) => (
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
                    <div key={i} className="bubble md"><ReactMarkdown>{part.text}</ReactMarkdown></div>
                  );
                }
                const info = toolPartInfo(part as AnyPart);
                return info ? <ToolTrace key={i} info={info} /> : null;
              })}
            </div>
          ))}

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

      <CartPanel refreshKey={`${finishedCartTools}-${status}`} />
    </div>
  );
}