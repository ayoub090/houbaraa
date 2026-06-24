/**
 * Next.js config — Air-gapped LAN deployment.
 * - `output: 'standalone'` produces a self-contained server bundle that can be
 *   copied onto the isolated sanctuary node with no network install step.
 * - No remote image hosts, no remote fonts: every asset is bundled locally.
 * - Strict CSP forbids any off-LAN origin (defence-in-depth for air-gap).
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,

  // No external image optimization service; only same-origin assets.
  images: {
    remotePatterns: [],
    unoptimized: true,
  },

  // Keep argon2 (native addon) external to the server bundle.
  // (Next 14 places this under `experimental`; it graduated to top-level in 15.)
  experimental: {
    serverComponentsExternalPackages: ["argon2"],
  },

  async headers() {
    const isDev = process.env.NODE_ENV !== "production";
    // Next.js dev (HMR / React Refresh) compiles modules via eval and uses a
    // websocket for live reload — both require relaxations that are NOT present
    // in the production bundle. Production stays strictly 'self'.
    const scriptSrc = isDev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
      : "script-src 'self' 'unsafe-inline'";
    const connectSrc = isDev ? "connect-src 'self' ws:" : "connect-src 'self'";

    const csp = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'", // bundled JetBrains Mono only
      "img-src 'self' data:",
      connectSrc, // no off-LAN calls in production
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), camera=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
