"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

interface GroupPayload {
  group: { id: string; status: string; expiresAt: string };
  restaurant: { name: string; isOpen: boolean };
  menu: { id: string; name: string; price: number; isVeg: boolean }[];
  byPerson: Record<string, { subtotal: number; items: { id: string; dishName: string; quantity: number; price: number }[] }>;
  total: number;
}

export default function GroupOrderPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<GroupPayload | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

  async function load() {
    const res = await fetch(`${apiBase}/api/group-carts/${token}`, { cache: "no-store" });
    if (!res.ok) {
      setError("Group link invalid ya expire ho chuka hai.");
      return;
    }
    setData(await res.json());
    setError(null);
  }

  useEffect(() => {
    if (token) load();
  }, [token]);

  async function addItem(dishId: string) {
    if (!name.trim()) {
      setError("Pehle apna naam enter karo.");
      return;
    }
    setBusyId(dishId);
    const res = await fetch(`${apiBase}/api/group-carts/${token}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dishId, quantity: 1, addedByName: name.trim() }),
    });
    setBusyId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Item add nahi hua.");
      return;
    }
    load();
  }

  if (!data) {
    return <main style={{ padding: 24 }}>{error ?? "Loading group cart…"}</main>;
  }

  return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: 24, display: "grid", gap: 20 }}>
      <header>
        <h1>{data.restaurant?.name ?? "Group Order"}</h1>
        <p className="muted">
          Status: {data.group.status} · Total: ₹{data.total}
        </p>
      </header>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Apna naam likho (e.g. Rahul)"
      />
      {error && <p className="warn">{error}</p>}

      <section style={{ display: "grid", gap: 10 }}>
        <h2>Menu</h2>
        {data.menu.map((dish) => (
          <div key={dish.id} className="order-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <b>{dish.name}</b>
              <div className="muted small">₹{dish.price} · {dish.isVeg ? "Veg" : "Non-Veg"}</div>
            </div>
            <button type="button" disabled={busyId === dish.id} onClick={() => addItem(dish.id)}>
              {busyId === dish.id ? "Adding…" : "Add"}
            </button>
          </div>
        ))}
      </section>

      <section style={{ display: "grid", gap: 10 }}>
        <h2>Per-person Breakdown</h2>
        {Object.entries(data.byPerson).map(([person, info]) => (
          <div key={person} className="order-card">
            <div className="order-top">
              <b>{person}</b>
              <span className="order-total">₹{info.subtotal}</span>
            </div>
            <ul className="muted small">
              {info.items.map((it) => (
                <li key={it.id}>{it.dishName} × {it.quantity} — ₹{it.price * it.quantity}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </main>
  );
}