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
    <div className="min-h-screen bg-[#090b0f] text-zinc-100 relative overflow-hidden flex items-center justify-center p-4 sm:p-8">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full bg-orange-500/12 blur-[130px]" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-white/10 bg-zinc-950/80 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Left: Product & MCP context */}
        <div className="lg:col-span-6 p-8 sm:p-10 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between bg-gradient-to-b from-orange-500/[0.06] to-transparent">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-xl bg-orange-500/15 border border-orange-400/30 flex items-center justify-center text-orange-400 font-semibold">
                TG
              </span>
              <div>
                <p className="text-sm font-semibold tracking-tight text-white">
                  Twiggy Genie
                </p>
                <p className="text-[11px] text-zinc-400">
                  MCP Commerce &amp; Safe Ordering
                </p>
              </div>
            </div>

            <h1 className="mt-8 text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-[1.15]">
              Order with natural language.{" "}
              <span className="text-orange-400">Enforced in code.</span>
            </h1>

            <p className="mt-4 text-sm text-zinc-400 leading-relaxed max-w-md">
              Every cart, allergen rule, Jain/veg filter, and confirmation lock
              is scoped to your account across Web chat and the{" "}
              <code className="text-zinc-200 bg-white/5 px-1.5 py-0.5 rounded">
                /mcp
              </code>{" "}
              endpoint.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-base font-semibold tabular-nums text-white">6</p>
                <p className="text-[11px] text-zinc-400">Cities</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-base font-semibold tabular-nums text-white">3,000</p>
                <p className="text-[11px] text-zinc-400">Dishes</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-base font-semibold tabular-nums text-white">8</p>
                <p className="text-[11px] text-zinc-400">MCP Tools</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {["Allergen Lock", "₹2k Re-Confirm", "Preview ID Required"].map((tag) => (
                <span
                  key={tag}
                  className="text-[11px] text-zinc-300 border border-white/10 bg-white/[0.03] px-2.5 py-1 rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Auth form */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-semibold tracking-tight text-white">
              {isLogin ? "Welcome back" : "Create your account"}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {isLogin
                ? "Sign in to access your diet profile, live cart, and orders."
                : "Set up your diet, allergens, and default budget once."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-zinc-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20 transition"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Password
                </label>
                {demoCredentials && isLogin && (
                  <button
                    type="button"
                    onClick={fillDemo}
                    className="text-[11px] text-orange-400 hover:text-orange-300 transition"
                  >
                    Fill demo account
                  </button>
                )}
              </div>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-zinc-900/90 px-3.5 py-2.5 pr-16 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-zinc-950 font-semibold text-sm py-2.5 transition cursor-pointer"
            >
              {loading ? "Signing in..." : isLogin ? "Log in" : "Create account"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-zinc-400">
            <span>
              {isLogin ? "New here?" : "Already have an account?"}{" "}
              <Link
                href={isLogin ? "/signup" : "/login"}
                className="text-orange-400 hover:text-orange-300 font-medium"
              >
                {isLogin ? "Sign up" : "Log in"}
              </Link>
            </span>
            <span className="text-zinc-500">Bearer auth enabled</span>
          </div>
        </div>
      </div>
    </div>
  );
}