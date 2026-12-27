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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);

    fetch("/api/cart", { cache: "no-store", signal: controller.signal })
      .then((r) => {
        if (r.status === 401) {
          window.location.href = "/login";
          return null;
        }
        if (!r.ok) {
          throw new Error("Could not load cart.");
        }
        return r.json();
      })
      .then((c: Cart | null) => {
        if (c) setCart(c);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError("Failed to sync cart.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [refreshKey]);

  const budgetPct = cart && cart.budget > 0 ? Math.min(100, (cart.total / cart.budget) * 100) : 0;

  return (
    <div className="cart-body" aria-label="Shopping cart">
      <div className="actions" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Your cart</h2>
        {cart && cart.itemCount > 0 && (
          <span className="muted small">
            {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
          </span>
        )}
      </div>

      {loading && !cart ? (
        <p className="muted small">Loading cart…</p>
      ) : error ? (
        <p className="error small" role="alert">{error}</p>
      ) : !cart || cart.items.length === 0 ? (
        <p className="muted">Nothing here yet. Ask Genie for something tasty.</p>
      ) : (
        <>
          {cart.restaurant?.name && (
            <p className="muted small" style={{ marginTop: 0 }}>{cart.restaurant.name}</p>
          )}
          <ul>
            {cart.items.map((i) => (
              <li key={i.dishId}>
                <span>
                  {i.quantity} × {i.name}
                </span>
                <span>₹{i.lineTotal}</span>
              </li>
            ))}
          </ul>
          <div className="total">
            <span>Total</span>
            <b>₹{cart.total}</b>
          </div>
          <div
            className="bar"
            role="progressbar"
            aria-valuenow={Math.round(budgetPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div style={{ width: `${budgetPct}%` }} className={cart.overBudget ? "over" : ""} />
          </div>
          <p className={`muted small ${cart.overBudget ? "error" : ""}`}>
            {cart.overBudget ? `Over your budget of ₹${cart.budget}` : `Budget ₹${cart.budget}`}
          </p>
          {cart.requiresHighValueConfirmation && (
            <p className="warn" role="status">
              Above ₹2000: Genie will ask again before ordering.
            </p>
          )}
          {cart.issues.map((s) => (
            <p key={s} className="error small" role="alert">
              {s}
            </p>
          ))}
        </>
      )}
    </div>
  );
}