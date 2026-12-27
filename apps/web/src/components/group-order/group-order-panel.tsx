"use client";

import { useCallback, useEffect, useState } from "react";
import "@/components/ui/group.css";

interface Props {
  userId: string;
  busy: boolean;
  /** Called after items are moved into the cart, so Genie can preview the order. */
  onImported: () => void;
}

interface View {
  group: { status: "OPEN" | "LOCKED" | "PLACED" | "EXPIRED" };
  people: { name: string; subtotal: number }[];
  total: number;
  itemCount: number;
}
interface Skipped { dishId: string; name: string; reason: string }

function errorText(body: any): string {
  return body?.error?.message ?? (typeof body?.error === "string" ? body.error : "Something went wrong.");
}

export function GroupOrderPanel({ userId, busy, onImported }: Props) {
  const storageKey = `twiggy-group:${userId}`;
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<Skipped[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      setToken(localStorage.getItem(storageKey));
    } catch {}
  }, [storageKey]);

  const forget = useCallback(() => {
    setToken(null);
    setView(null);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    if (!token) return;
    let stop = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/group-public/${token}`, { cache: "no-store" });
        if (res.status === 404 || res.status === 410) return !stop && forget();
        if (res.ok && !stop) setView(await res.json());
      } catch {}
    };
    poll();
    const id = setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [token, forget]);

  const link = token && typeof window !== "undefined" ? `${window.location.origin}/group/${token}` : "";

  async function start() {
    setWorking(true);
    setError(null);
    setSkipped([]);
    try {
      const res = await fetch("/api/group-host", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(errorText(body));
      setToken(body.token);
      try {
        localStorage.setItem(storageKey, body.token);
      } catch {}
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  async function importAll() {
    if (!token) return;
    setWorking(true);
    setError(null);
    try {
      const res = await fetch(`/api/group-host/${token}/import`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(errorText(body));
      setSkipped(body.skipped ?? []);
      setView((v) => (v ? { ...v, group: { status: "LOCKED" } } : v));
      onImported();
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Couldn't copy. Select the link and copy it manually.");
    }
  }

  const status = view?.group.status;
  const waText = `Join my Twiggy group order and pick what you want: ${link}`;

  return (
    <section className="gop" aria-label="Group order">
      <div className="gop-head">
        <h2>Group order</h2>
        {status && <span className={`gp-status s-${status.toLowerCase()}`}>{status === "OPEN" ? "Open" : status.toLowerCase()}</span>}
      </div>

      {!token ? (
        <>
          <p className="muted small">Order with friends. Add a dish from the restaurant to your cart, then share a link so everyone picks their own.</p>
          <button type="button" onClick={start} disabled={working || busy}>{working ? "Creating…" : "Start group order"}</button>
        </>
      ) : (
        <>
          <div className="gop-link">
            <input readOnly value={link} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="ghost" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <div className="gop-share">
            <a className="gop-wa" href={`https://wa.me/?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
            <a href={link} target="_blank" rel="noreferrer">Open page</a>
          </div>

          {view && (
            <div className="gop-stats">
              <span><b>{view.people.length}</b> joined</span>
              <span><b>{view.itemCount}</b> items</span>
              <span><b>₹{view.total}</b></span>
            </div>
          )}
          {view && view.people.length > 0 && (
            <ul className="gop-people">
              {view.people.map((p) => <li key={p.name}><span>{p.name}</span><span>₹{p.subtotal}</span></li>)}
            </ul>
          )}

          {status === "OPEN" && (
            <button type="button" onClick={importAll} disabled={working || busy || !view || view.itemCount === 0}>
              {working ? "Adding…" : "Add all to my cart & preview"}
            </button>
          )}
          {status === "LOCKED" && <p className="muted small">Everyone's picks are in your cart. Say yes to Genie's preview to place the order.</p>}
          {(status === "PLACED" || status === "EXPIRED") && (
            <button type="button" className="ghost" onClick={forget}>Start a new group</button>
          )}
        </>
      )}

      {skipped.length > 0 && (
        <div className="gop-skipped" role="status">
          <b>Skipped, they break your profile:</b>
          <ul>{skipped.map((s) => <li key={s.dishId}>{s.name}</li>)}</ul>
        </div>
      )}
      {error && <p className="gp-error" role="alert">{error}</p>}
    </section>
  );
}