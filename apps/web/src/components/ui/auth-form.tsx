"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  ["veg", "Vegetarian"],
  ["eggetarian", "Eggetarian"],
  ["jain", "Jain"],
  ["nonveg", "Non-veg"],
] as const;

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { email: f.get("email"), password: f.get("password") };
    if (mode === "signup") {
      Object.assign(body, {
        name: f.get("name") || undefined,
        address: f.get("address") || undefined,
        city: f.get("city"),
        diet: f.get("diet"),
        allergens: String(f.get("allergens") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        budget: Number(f.get("budget") || 500),
      });
    }
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      router.push("/chat");
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => null);
    const first = data?.error?.details?.[0];
    setError(first ? `${first.path}: ${first.message}` : (data?.error?.message ?? "Something went wrong"));
    setBusy(false);
  }

  return (
    <main className="auth">
      <form className="card" onSubmit={onSubmit}>
        <h1>Twiggy Genie</h1>
        <p className="muted">{mode === "login" ? "Log in to order" : "Create your account"}</p>

        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></label>

        {mode === "signup" && (
          <>
            <label>Name<input name="name" /></label>
            <label>Delivery address<input name="address" required placeholder="Flat, street, area" /></label>
            <div className="row">
              <label>City
                <select name="city" defaultValue="Bengaluru">{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label>Diet
                <select name="diet" defaultValue="veg">{DIETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
            </div>
            <label>Allergens <span className="muted">(comma separated)</span>
              <input name="allergens" placeholder="peanut, dairy" />
            </label>
            <label>Default budget (₹)<input name="budget" type="number" min={50} defaultValue={500} /></label>
          </>
        )}

        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Sign up"}</button>
        <p className="muted center">
          {mode === "login" ? <>New here? <Link href="/signup">Sign up</Link></> : <>Have an account? <Link href="/login">Log in</Link></>}
        </p>
      </form>
    </main>
  );
}