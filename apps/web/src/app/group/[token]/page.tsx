"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import "@/components/ui/group.css";

type Diet = "any" | "veg" | "eggetarian" | "jain" | "nonveg";

interface Dish {
  id: string;
  name: string;
  price: number;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  rating: number;
  prepMinutes: number;
  available: boolean;
}
interface PersonItem { id: string; dishId: string; dishName: string; quantity: number; price: number }
interface Person { name: string; subtotal: number; items: PersonItem[] }
interface GroupPayload {
  group: { status: "OPEN" | "LOCKED" | "PLACED" | "EXPIRED"; expiresAt: string; hostName: string };
  restaurant: { id: string; name: string; isOpen: boolean; city: string } | null;
  menu: Dish[];
  people: Person[];
  total: number;
  itemCount: number;
}

const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];
const NAME_KEY = "twiggy-group-name";

const normName = (s: string) => s.trim().replace(/\s+/g, " ");

function vegKind(vegType: string): "veg" | "egg" | "non" {
  const v = String(vegType).toLowerCase();
  if (v.includes("non")) return "non";
  if (v.includes("egg")) return "egg";
  return "veg";
}

function errorText(body: any): string {
  const first = body?.error?.details?.[0];
  if (first?.message) return String(first.message);
  if (typeof body?.error === "string") return body.error;
  return body?.error?.message ?? "Something went wrong. Please try again.";
}

const STATUS_COPY: Record<GroupPayload["group"]["status"], string> = {
  OPEN: "Open: add your picks",
  LOCKED: "Host is checking out",
  PLACED: "Order placed",
  EXPIRED: "Link expired",
};

export default function GroupOrderPage() {
  const { token } = useParams<{ token: string }>();
  const base = `/api/group-public/${token}`;

  const [data, setData] = useState<GroupPayload | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<Diet>("any");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {}
  }, [name]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(base, { cache: "no-store" });
      if (res.status === 404) return setFatal("We couldn't find this group order. Check the link with your friend.");
      if (res.status === 410) return setFatal("This group link has expired. Ask the host for a fresh one.");
      if (!res.ok) return;
      setData(await res.json());
      setFatal(null);
    } catch {
      /* transient network error: the next poll will retry */
    }
  }, [base]);

  useEffect(() => {
    if (!token) return;
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 5000);
    return () => clearInterval(id);
  }, [token, load]);

  const cleanName = normName(name);
  const isOpen = data?.group.status === "OPEN" && data.restaurant?.isOpen !== false;
  const mine = useMemo(
    () => data?.people.find((p) => p.name.toLowerCase() === cleanName.toLowerCase()) ?? null,
    [data, cleanName],
  );

  async function addItem(dishId: string) {
    if (!cleanName) {
      setError("Enter your name first so everyone knows what you picked.");
      return;
    }
    setBusyId(dishId);
    setError(null);
    const hasProfile = diet !== "any" || allergens.length > 0;
    try {
      const res = await fetch(`${base}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dishId,
          quantity: 1,
          name: cleanName,
          profile: hasProfile ? { diet: diet === "any" ? "nonveg" : diet, allergens } : undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(errorText(body));
      else setData(body);
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeOne(itemId: string) {
    setBusyId(itemId);
    setError(null);
    try {
      const res = await fetch(`${base}/items/${itemId}?name=${encodeURIComponent(cleanName)}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(errorText(body));
      else setData(body);
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  if (fatal) {
    return (
      <main className="gp-page">
        <div className="gp-top"><span className="gp-brand"><i>TG</i>Twiggy Genie</span><ThemeToggle /></div>
        <div className="gp-card gp-center"><h2>Link problem</h2><p className="muted">{fatal}</p></div>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="gp-page">
        <div className="gp-top"><span className="gp-brand"><i>TG</i>Twiggy Genie</span><ThemeToggle /></div>
        <div className="gp-card gp-center"><p className="muted">Loading group order…</p></div>
      </main>
    );
  }

  const status = data.group.status;

  return (
    <main className="gp-page">
      <div className="gp-top">
        <span className="gp-brand"><i>TG</i>Twiggy Genie</span>
        <ThemeToggle />
      </div>

      <section className="gp-hero">
        <span className={`gp-status s-${status.toLowerCase()}`}>{STATUS_COPY[status]}</span>
        <h1>{data.restaurant?.name ?? "Group order"}</h1>
        <p>{data.group.hostName} is ordering for the group. Pick what you want and it lands in one order.</p>
        <div className="gp-stats">
          <span><b>{data.people.length}</b> {data.people.length === 1 ? "person" : "people"}</span>
          <span><b>{data.itemCount}</b> {data.itemCount === 1 ? "item" : "items"}</span>
          <span><b>₹{data.total}</b> total</span>
        </div>
      </section>

      {!isOpen && (
        <div className="gp-banner" role="status">
          {data.restaurant?.isOpen === false && status === "OPEN"
            ? "The restaurant is closed right now, so nothing can be added."
            : status === "PLACED"
              ? "The host has placed this order. Thanks for joining!"
              : "The host has locked this order. No more items can be added."}
        </div>
      )}

      <section className="gp-card">
        <h2>Who are you?</h2>
        <input
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name (e.g. Rahul)"
          aria-label="Your name"
        />
        <details className="gp-prefs">
          <summary>My diet and allergies (optional)</summary>
          <div className="gp-prefs-body">
            <label className="gp-label">Diet
              <select value={diet} onChange={(e) => setDiet(e.target.value as Diet)}>
                <option value="any">No restriction</option>
                <option value="veg">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="jain">Jain</option>
                <option value="nonveg">Non-veg</option>
              </select>
            </label>
            <div className="gp-label">Allergies
              <div className="gp-chips">
                {ALLERGENS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={allergens.includes(a) ? "on" : ""}
                    onClick={() => setAllergens((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))}
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>
            <p className="muted small">We will refuse dishes that break these, on top of the host's own rules.</p>
          </div>
        </details>
        {error && <p className="gp-error" role="alert">{error}</p>}
      </section>

      <section className="gp-card">
        <h2>Menu</h2>
        <div className="gp-menu">
          {data.menu.map((d) => {
            const kind = vegKind(d.vegType);
            const disabled = !isOpen || !d.available || busyId === d.id;
            return (
              <div key={d.id} className={`gp-dish ${d.available ? "" : "off"}`}>
                <div className="gp-dish-info">
                  <b><span className={`gp-dot ${kind}`} aria-label={kind === "non" ? "Non-veg" : kind === "egg" ? "Egg" : "Veg"} />{d.name}</b>
                  <span className="muted small">
                    ₹{d.price} · ★ {d.rating.toFixed(1)} · {d.prepMinutes} min
                    {d.spiceLevel > 0 ? ` · ${"🌶".repeat(Math.min(d.spiceLevel, 3))}` : ""}
                    {d.jainFriendly ? " · Jain" : ""}
                  </span>
                  {d.allergens.length > 0 && <span className="gp-allergens">contains {d.allergens.join(", ").replace(/_/g, " ")}</span>}
                  {!d.available && <span className="gp-unavail">Not available for this order</span>}
                </div>
                <button type="button" disabled={disabled} onClick={() => addItem(d.id)}>
                  {busyId === d.id ? "…" : "Add"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="gp-card">
        <h2>Who's getting what</h2>
        {data.people.length === 0 ? (
          <p className="muted">Nothing yet. Be the first to add something.</p>
        ) : (
          <div className="gp-people">
            {data.people.map((p) => {
              const isMine = mine?.name === p.name;
              return (
                <div key={p.name} className={`gp-person ${isMine ? "me" : ""}`}>
                  <div className="gp-person-top">
                    <b>{p.name}{isMine ? " (you)" : ""}</b>
                    <span className="gp-sub">₹{p.subtotal}</span>
                  </div>
                  <ul>
                    {p.items.map((it) => (
                      <li key={it.id}>
                        <span>{it.dishName} × {it.quantity}</span>
                        <span className="gp-line">
                          ₹{it.price * it.quantity}
                          {isMine && isOpen && (
                            <button type="button" className="gp-minus" aria-label={`Remove one ${it.dishName}`} disabled={busyId === it.id} onClick={() => removeOne(it.id)}>−</button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}