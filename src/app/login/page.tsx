"use client";

/**
 * /login — Obsidian Scientific HUD Terminal landing screen.
 * Achromatic base, monospace, sharp borders (no radius > 4px), EN/AR ready.
 * Posts JSON to /api/auth/login; the cookie is set server-side (httpOnly).
 */
import { useState, useTransition, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getDictionary, DIR, type Locale } from "@/i18n/dictionaries";
import { LOCALE_COOKIE } from "@/lib/auth/constants";

export default function LoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  // Only honour in-app dashboard targets; anything else (incl. bare "/") → console.
  const rawNext = params.get("next");
  const next = rawNext && rawNext.startsWith("/dashboard") ? rawNext : "/dashboard/saisie";

  const [locale, setLocale] = useState<Locale>("en");
  const dict = getDictionary(locale);
  const t = dict.login;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function switchLocale(loc: Locale) {
    setLocale(loc);
    // Persist for server-side <html dir> negotiation on subsequent loads.
    document.cookie = `${LOCALE_COOKIE}=${loc}; path=/; max-age=31536000; samesite=strict`;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        startTransition(() => router.replace(next));
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error === "INACTIVE" ? t.inactive : t.invalid);
    } catch {
      setError(t.network);
    }
  }

  return (
    <main
      dir={DIR[locale]}
      className="flex min-h-screen items-center justify-center bg-obsidian-900 p-4 font-mono"
    >
      <div className="w-full max-w-sm border border-edge-strong bg-obsidian-800 shadow-hud">
        {/* Title bar */}
        <header className="flex items-center justify-between border-b border-edge-strong bg-obsidian-700 px-3 py-2">
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-widest text-ink">
              {dict.app.title}
            </div>
            <div className="text-2xs tracking-widest text-ink-faint">
              {dict.app.subtitle}
            </div>
          </div>
          <div className="flex gap-px border border-edge text-2xs">
            {(["en", "ar"] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => switchLocale(loc)}
                aria-pressed={locale === loc}
                className={
                  "px-2 py-1 uppercase " +
                  (locale === loc
                    ? "bg-status-blue text-white"
                    : "bg-obsidian-700 text-ink-dim hover:text-ink")
                }
              >
                {loc}
              </button>
            ))}
          </div>
        </header>

        <form onSubmit={onSubmit} className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-2xs tracking-widest text-ink-faint">
            <span className="hud-badge bg-status-green" aria-hidden />
            {t.heading}
          </div>

          <label className="block">
            <span className="mb-1 block text-2xs tracking-widest text-ink-dim">
              {t.username}
            </span>
            <input
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-none border border-edge bg-obsidian-900 px-2 py-1.5 text-sm text-ink outline-none focus:border-status-blue"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-2xs tracking-widest text-ink-dim">
              {t.password}
            </span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-none border border-edge bg-obsidian-900 px-2 py-1.5 text-sm text-ink outline-none focus:border-status-blue"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 border border-status-red/60 bg-status-red/10 px-2 py-1.5 text-xs text-status-red"
            >
              <span className="hud-badge bg-status-red" aria-hidden />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-none border border-status-blue bg-status-blue/20 py-2 text-sm font-bold tracking-widest text-ink hover:bg-status-blue/30 disabled:opacity-50"
          >
            {pending ? t.submitting : t.submit}
          </button>
        </form>

        <footer className="border-t border-edge px-3 py-1.5 text-center text-2xs tracking-widest text-ink-faint">
          LAN · AIR-GAPPED · NO EXTERNAL AUTH
        </footer>
      </div>
    </main>
  );
}
