"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = await res.json();
      if (!res.ok || !body.success) {
        setError(body.error ?? "Login gagal.");
        return;
      }
      const from = searchParams.get("from") ?? "/";
      router.replace(from.startsWith("/") ? from : "/");
      router.refresh();
    } catch {
      setError("Network error. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center px-4">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px]" />
      </div>
      <form
        onSubmit={handleSubmit}
        className="relative z-10 glass-card p-8 w-full max-w-sm space-y-5"
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight mb-1">
            <span className="gradient-text">Meeting</span>{" "}
            <span className="text-foreground">Command Center</span>
          </h1>
          <p className="text-sm text-muted">Internal tool — masukkan password.</p>
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium text-muted">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete="current-password"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        {error && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!password || loading}
          className="btn-glow w-full px-6 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? "Memverifikasi..." : "Masuk"}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
