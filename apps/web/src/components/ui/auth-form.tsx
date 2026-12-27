"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ThemeToggle } from "./theme-toggle";
import "./auth.css";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  ["veg", "Vegetarian", "\u{1F96C}"],
  ["eggetarian", "Eggetarian", "\u{1F95A}"],
  ["jain", "Jain", "\u{1FAD8}"],
  ["nonveg", "Non-veg", "\u{1F357}"],
] as const;
const ALLERGEN_CHIPS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

const FEATURES = [
  { tone: "green", tag: "Guardrails", title: "Safe by code, not by prompt", text: "Diet, allergens and closed restaurants are blocked in the server, so the AI cannot slip past them.", chips: ["Allergen-safe", "Diet-aware"] },
  { tone: "lime", tag: "MCP engine", title: "Preview, then confirm", text: "Nothing is ordered without a single-use confirmation id. Orders above \u20B92000 ask you again.", chips: ["10 typed tools", "Single-use id"] },
  { tone: "white", tag: "Live", title: "Track every step", text: "Placed, accepted, preparing, out for delivery, delivered. Ask Genie anytime.", chips: ["Live status", "Smart ETA"] },
] as const;

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [allergens, setAllergens] = useState("");

  function toggleAllergen(a: string) {
    const list = allergens.split(",").map((s) => s.trim()).filter(Boolean);
    const next = list.includes(a) ? list.filter((x) => x !== a) : [...list, a];
    setAllergens(next.join(", "));
  }
  const selected = allergens.split(",").map((s) => s.trim()).filter(Boolean);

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
    <main className="ag-page">
      <ThemeToggle className="ag-theme" />
      <aside className="ag-hero">
        <div className="ag-hero-inner">
          <div className="ag-brand"><span className="ag-logo">TG</span>TWIGGY GENIE</div>

          <span className="ag-pill">6 cities &middot; 120 restaurants &middot; 3,000 dishes</span>
          <h2 className="ag-headline">
            Hungry?<br /><span>Just ask.</span><br />Genie does the rest.
          </h2>
          <p className="ag-sub">
            Say &ldquo;something spicy under &#8377;300, no peanuts&rdquo; and Genie finds it, checks it
            against your diet and allergens, and orders only after you say yes.
          </p>

          <div className="ag-cards">
            {FEATURES.map((c) => (
              <div key={c.title} className={`ag-fcard ag-${c.tone}`}>
                <small>{c.tag}</small>
                <b>{c.title}</b>
                <p>{c.text}</p>
                <div>{c.chips.map((x) => <i key={x}>{x}</i>)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="ag-checker" aria-hidden />
      </aside>

      <section className="ag-formside">
        <form className="ag-card" onSubmit={onSubmit}>
          <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="ag-lead">
            {mode === "login" ? "Log in and let Genie pick your next meal." : "Tell us how you eat once. Genie remembers."}
          </p>

          <label className="ag-field"><span>Email</span>
            <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
          </label>
          <label className="ag-field"><span>Password</span>
            <input name="password" type="password" required minLength={mode === "signup" ? 8 : 1}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} />
          </label>

          {mode === "signup" && (
            <>
              <label className="ag-field"><span>Name</span><input name="name" placeholder="Your name" /></label>
              <label className="ag-field"><span>Delivery address</span>
                <input name="address" required placeholder="Flat, street, area" />
              </label>
              <label className="ag-field"><span>City</span>
                <select name="city" defaultValue="Bengaluru">{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>

              <fieldset className="ag-field">
                <span>Diet</span>
                <div className="ag-diets">
                  {DIETS.map(([v, l, icon]) => (
                    <label key={v} className="ag-diet">
                      <input type="radio" name="diet" value={v} defaultChecked={v === "veg"} />
                      <em><b>{icon}</b>{l}</em>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="ag-field">
                <span>Allergens <small>(tap or type, comma separated)</small></span>
                <div className="ag-chips">
                  {ALLERGEN_CHIPS.map((a) => (
                    <button type="button" key={a} className={selected.includes(a) ? "on" : ""} onClick={() => toggleAllergen(a)}>
                      {a.replace("_", " ")}
                    </button>
                  ))}
                </div>
                <input name="allergens" value={allergens} onChange={(e) => setAllergens(e.target.value)} placeholder="peanut, dairy" />
              </div>

              <label className="ag-field"><span>Default budget (&#8377;)</span>
                <input name="budget" type="number" min={50} defaultValue={500} />
              </label>
            </>
          )}

          {error && <p className="ag-error" role="alert">{error}</p>}
          <button className="ag-submit" disabled={busy}>
            {busy ? "Please wait\u2026" : mode === "login" ? "Log in \u2192" : "Sign up \u2192"}
          </button>
          <p className="ag-switch">
            {mode === "login" ? <>New here? <Link href="/signup">Create an account</Link></> : <>Have an account? <Link href="/login">Log in</Link></>}
          </p>
        </form>
      </section>
    </main>
  );
}