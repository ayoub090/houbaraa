"use client";

/**
 * Keyboard-first quick-entry bar for the Saisie console.
 * - Global "/" focuses the input from anywhere on the page.
 * - Detects whether the token is a BIRD ring or an EGG code and routes intent.
 * - Esc clears. Enter commits (wired to the breeding/incubation APIs in a later
 *   phase; here it classifies + echoes so operators get instant feedback).
 */
import { useEffect, useRef, useState } from "react";

type Kind = "EGG" | "BIRD" | "UNKNOWN";

// EGG codes look like "E2024-042"; bird rings like "M-A142" / "F-B021".
const EGG_RE = /^E\d{4}-\d{1,4}$/i;
const RING_RE = /^[MF]-[A-Z]?\d{1,5}$/i;

function classify(raw: string): Kind {
  const v = raw.trim();
  if (EGG_RE.test(v)) return "EGG";
  if (RING_RE.test(v)) return "BIRD";
  return "UNKNOWN";
}

const KIND_STYLE: Record<Kind, string> = {
  EGG: "bg-status-blue text-white",
  BIRD: "bg-status-green text-white",
  UNKNOWN: "bg-status-grey text-ink",
};

export function QuickEntryBar({
  hint,
  label,
}: {
  hint: string;
  label: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [log, setLog] = useState<{ kind: Kind; value: string }[]>([]);

  const kind = classify(value);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function commit() {
    const v = value.trim();
    if (!v) return;
    setLog((prev) => [{ kind: classify(v), value: v }, ...prev].slice(0, 6));
    setValue("");
  }

  return (
    <section className="border border-edge-strong bg-obsidian-800">
      <header className="flex items-center justify-between border-b border-edge bg-obsidian-700 px-2 py-1">
        <span className="text-2xs font-bold tracking-widest text-ink-dim">
          {label}
        </span>
        <kbd className="border border-edge px-1 text-2xs text-ink-faint">/</kbd>
      </header>

      <div className="flex items-stretch gap-px p-2">
        <span
          className={
            "flex w-16 items-center justify-center text-2xs font-bold tracking-widest " +
            KIND_STYLE[kind]
          }
        >
          {kind}
        </span>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setValue("");
          }}
          placeholder={hint}
          spellCheck={false}
          className="hud-num min-w-0 flex-1 rounded-none border border-edge bg-obsidian-900 px-2 py-1.5 text-sm uppercase text-ink outline-none placeholder:normal-case placeholder:text-ink-faint focus:border-status-blue"
        />
      </div>

      {log.length > 0 && (
        <ul className="max-h-24 overflow-auto border-t border-edge text-2xs">
          {log.map((item, i) => (
            <li
              key={i}
              className="flex items-center gap-2 border-b border-edge/60 px-2 py-1"
            >
              <span
                className={"hud-badge " + KIND_STYLE[item.kind].split(" ")[0]}
                aria-hidden
              />
              <span className="text-ink-dim">{item.kind}</span>
              <span className="hud-num text-ink">{item.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
