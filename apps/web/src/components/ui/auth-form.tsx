"use client";

import React, { useState } from "react";
import Link from "next/link";

type AuthFormProps = {
  mode?: "login" | "signup";
  onSubmit?: (payload: { email: string; password: string }) => Promise<void> | void;
  demoCredentials?: { email: string; password: string };
};

export function AuthForm({
  mode = "login",
  onSubmit,
  demoCredentials,
}: AuthFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLogin = mode === "login";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || password.length < 6) {
      setError("Enter a valid email and a password (min 6 characters).");
      return;
    }

    try {
      setLoading(true);
      await onSubmit?.({ email: email.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    if (!demoCredentials) return;
    setEmail(demoCredentials.email);
    setPassword(demoCredentials.password);
    setError(null);
  }

  return (
    <div className="auth">
      <div className="card" style={{ maxWidth: 480, gap: 16 }}>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <div className="actions" style={{ gap: 10 }}>
            <span
              aria-hidden="true"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
                fontSize: 13,
                color: "var(--brand)",
                background: "rgba(252, 128, 25, 0.14)",
                border: "1px solid rgba(252, 128, 25, 0.35)",
              }}
            >
              TG
            </span>
            <div>
              <h1 style={{ fontSize: 20, lineHeight: 1.2 }}>Twiggy Genie</h1>
              <div className="muted small">MCP Commerce &amp; Safe Ordering</div>
            </div>
          </div>
          <span className="muted small">/mcp</span>
        </div>

        <p className="muted small" style={{ margin: 0 }}>
          Every cart, allergen rule, Jain/veg filter, and confirmation lock is
          scoped to your account across Web chat and MCP.
        </p>

        <div className="row">
          <div className="trace done">
            <strong>6</strong> <span className="muted small">Cities</span>
          </div>
          <div className="trace done">
            <strong>3,000</strong> <span className="muted small">Dishes</span>
          </div>
        </div>

        <div className="actions">
          {["Allergen Lock", "₹2k Re-Confirm", "Preview ID Required"].map((tag) => (
            <button key={tag} type="button" className="chip" tabIndex={-1}>
              {tag}
            </button>
          ))}
        </div>

        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {isLogin ? "Welcome back" : "Create your account"}
          </h2>
          <div className="muted small">
            {isLogin
              ? "Sign in to access your diet profile, live cart, and orders."
              : "Set up your diet, allergens, and default budget once."}
          </div>
        </div>

        {error && (
          <div className="error small" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate style={{ display: "grid", gap: 12 }}>
          <label htmlFor="auth-email">
            Email
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label htmlFor="auth-password">
            <span className="actions" style={{ justifyContent: "space-between", width: "100%" }}>
              <span>Password</span>
              {demoCredentials && isLogin && (
                <button
                  type="button"
                  className="ghost"
                  onClick={fillDemo}
                  style={{ padding: "3px 8px", fontSize: 12 }}
                >
                  Fill demo account
                </button>
              )}
            </span>
            <span className="actions" style={{ flexWrap: "nowrap", width: "100%" }}>
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                className="ghost"
                onClick={() => setShowPassword((s) => !s)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </label>

          <button type="submit" disabled={loading}>
            {loading ? "Signing in..." : isLogin ? "Log in" : "Create account"}
          </button>
        </form>

        <div className="actions small muted" style={{ justifyContent: "space-between" }}>
          <span>
            {isLogin ? "New here?" : "Already have an account?"}{" "}
            <Link href={isLogin ? "/signup" : "/login"}>
              {isLogin ? "Sign up" : "Log in"}
            </Link>
          </span>
          <span>Bearer auth enabled</span>
        </div>
      </div>
    </div>
  );
}