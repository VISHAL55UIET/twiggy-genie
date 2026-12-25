"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { toolPartInfo, type AnyPart } from "@/lib/agent/tool-parts";
import { CartPanel } from "../cart-panel/cart-panel";
import { ToolTrace } from "../tool-trace/tool-trace";

const transport = new DefaultChatTransport({ api: "/api/chat" });
const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "clear_cart", "view_cart", "place_order"]);
const SUGGESTIONS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Best rated desserts near me",
  "I want biryani for two",
];

interface Props {
  user: { name: string; diet: string; allergens: string[]; city: string | null; budget: number };
}

export function ChatView({ user }: Props) {
  const router = useRouter();
  const { messages, sendMessage, status, error, stop } = useChat({ transport });
  const [input, setInput] = useState("");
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
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const busy = status === "submitted" || status === "streaming";

  function submit(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setInput("");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="shell">
      <section className="chat">
        <header>
          <div>
            <b>Twiggy Genie</b>
            <span className="muted small"> · {user.name} · {user.diet}{user.allergens.length ? ` · no ${user.allergens.join(", ")}` : ""} · {user.city ?? "no city"}</span>
          </div>
          <button className="ghost" onClick={logout}>Log out</button>
        </header>

        <div className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <h2>What are you craving?</h2>
              <div className="chips">
                {SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => submit(s)}>{s}</button>)}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              {m.parts.map((part, i) => {
                if (part.type === "text") {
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

          {status === "submitted" && <div className="msg assistant"><div className="bubble muted">Genie is thinking…</div></div>}
          {error && <p className="error">Something went wrong. Please try again.</p>}
          <div ref={endRef} />
        </div>

        <form className="composer" onSubmit={(e) => { e.preventDefault(); submit(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask for food, edit your cart, or say yes to confirm…" autoFocus />
          {busy ? <button type="button" onClick={() => stop()}>Stop</button> : <button disabled={!input.trim()}>Send</button>}
        </form>
      </section>

      <CartPanel refreshKey={`${finishedCartTools}-${status}`} />
    </div>
  );
}