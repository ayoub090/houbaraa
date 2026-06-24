import type { Config } from "tailwindcss";

/**
 * OBSIDIAN SCIENTIFIC HUD TERMINAL — Tailwind theme.
 * Achromatic slate/zinc dark base, high-contrast borders, monospace-first,
 * border-radius capped at 4px. Colors route through CSS variables defined in
 * globals.css so the palette is themeable without a rebuild.
 */
const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Achromatic obsidian bases (#020617 / #0F172A territory)
        obsidian: {
          900: "var(--hud-bg-900)", // deepest void  #020617
          800: "var(--hud-bg-800)", // panel base    #0B1120
          700: "var(--hud-bg-700)", // raised panel  #0F172A
          600: "var(--hud-bg-600)", // hover         #1E293B
        },
        edge: {
          DEFAULT: "var(--hud-border)", // sharp high-contrast border
          strong: "var(--hud-border-strong)",
        },
        ink: {
          DEFAULT: "var(--hud-text)", // high-contrast primary text
          dim: "var(--hud-text-dim)", // secondary
          faint: "var(--hud-text-faint)", // tertiary / labels
        },
        // Status badge scale (sharp squares, no soft tints)
        status: {
          grey: "var(--st-grey)", // Unassigned / Inactive
          green: "var(--st-green)", // Healthy / Active
          amber: "var(--st-amber)", // Vet care / Warning
          blue: "var(--st-blue)", // Receptive / Insemination
          red: "var(--st-red)", // Contaminated / Dead
        },
        // Sex-coding accents for pedigree ancestors
        sex: {
          m: "var(--sex-m)",
          f: "var(--sex-f)",
        },
      },
      borderRadius: {
        none: "0px",
        sharp: "2px",
        DEFAULT: "4px", // hard cap — nothing rounder than this
      },
      fontFamily: {
        // Bundled locally; CSS var falls back to system mono only.
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        sans: ["var(--font-mono)", "ui-monospace", "monospace"], // mono-first UI
      },
      fontSize: {
        // Dense scale tuned for 1080p sanctuary laptops.
        "2xs": ["0.6875rem", { lineHeight: "0.9rem" }],
        xs: ["0.75rem", { lineHeight: "1rem" }],
        sm: ["0.8125rem", { lineHeight: "1.1rem" }],
      },
      spacing: {
        // Compact margins — space-saving dense layout.
        "0.5": "0.125rem",
        "1.5": "0.375rem",
        "2.5": "0.625rem",
      },
      boxShadow: {
        hud: "0 0 0 1px var(--hud-border), inset 0 0 0 1px rgba(255,255,255,0.02)",
      },
    },
  },
  plugins: [],
};

export default config;
