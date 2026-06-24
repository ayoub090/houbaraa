"use client";

/**
 * NavControls — client island for the dashboard HUD bar.
 * Hot-swappable EN/AR language switch (sets the locale cookie + refreshes so the
 * server re-renders with the correct <html dir>) and a local logout action.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE } from "@/lib/auth/constants";
import type { Locale } from "@/i18n/dictionaries";

export function NavControls({
  initialLocale,
  logoutLabel,
}: {
  initialLocale: Locale;
  logoutLabel: string;
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [busy, setBusy] = useState(false);

  function switchLocale(loc: Locale) {
    setLocale(loc);
    document.cookie = `${LOCALE_COOKIE}=${loc}; path=/; max-age=31536000; samesite=strict`;
    router.refresh();
  }

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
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
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className="rounded-none border border-status-red/60 bg-status-red/10 px-2 py-1 text-2xs font-bold tracking-widest text-status-red hover:bg-status-red/20 disabled:opacity-40"
      >
        {logoutLabel}
      </button>
    </div>
  );
}
