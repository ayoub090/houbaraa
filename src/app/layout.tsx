import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/auth/constants";
import { normalizeLocale, DIR } from "@/i18n/dictionaries";
import "./globals.css";

export const metadata: Metadata = {
  title: "Houbara Sanctuary ERP · LIMS",
  description: "Air-gapped breeding & incubation terminal",
  robots: { index: false, follow: false }, // internal LAN tool
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-side locale negotiation → sets <html dir> for native RTL.
  const locale = normalizeLocale(cookies().get(LOCALE_COOKIE)?.value);

  return (
    <html lang={locale} dir={DIR[locale]} className="dark">
      <body className="bg-obsidian-900 text-ink antialiased">{children}</body>
    </html>
  );
}
