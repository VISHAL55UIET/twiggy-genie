"use client";

import { useEffect, useState } from "react";

interface Cart {
  restaurant: { id: string; name: string } | null;
  items: { dishId: string; name: string; unitPrice: number; quantity: number; lineTotal: number; spiceLevel: number }[];
  itemCount: number;
  total: number;
  budget: number;
  overBudget: boolean;
  requiresHighValueConfirmation: boolean;
  issues: string[];
}

export function CartPanel({ refreshKey }: { refreshKey: string }) {
  const [cart, setCart] = useState<Cart | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cart", { cache: "no-store" })
      .then((r) => {
        if (r.status === 401) window.location.href = "/login";
        return r.ok ? r.json() : null;
      })
      .then((c) => !cancelled && setCart(c))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <aside className="cart">
      <h2>Your cart</h2>
      {!cart || cart.items.length === 0 ? (
        <p className="muted">Nothing here yet. Ask Genie for something tasty.</p>
      ) : (
        <>
          <p className="muted">{cart.restaurant?.name}</p>
          <ul>
            {cart.items.map((i) => (
              <li key={i.dishId}>
                <span>{i.quantity} × {i.name}</span>
                <span>₹{i.lineTotal}</span>
              </li>
            ))}
          </ul>
          <div className="total"><span>Total</span><b>₹{cart.total}</b></div>
          <div className="bar"><div style={{ width: `${Math.min(100, (cart.total / cart.budget) * 100)}%` }} className={cart.overBudget ? "over" : ""} /></div>
          <p className={`muted small ${cart.overBudget ? "error" : ""}`}>
            {cart.overBudget ? `Over your budget of ₹${cart.budget}` : `Budget ₹${cart.budget}`}
          </p>
          {cart.requiresHighValueConfirmation && <p className="warn">Above ₹2000: Genie will ask again before ordering.</p>}
          {cart.issues.map((s) => <p key={s} className="error small">{s}</p>)}
        </>
      )}
    </aside>
  );
}