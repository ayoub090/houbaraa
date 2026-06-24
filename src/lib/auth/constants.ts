/**
 * Edge-safe auth constants.
 *
 * This module is intentionally dependency-free: no `argon2`, no `prisma`, no
 * `server-only`, no `next/headers`. It is the ONLY auth module the Edge
 * middleware may import, guaranteeing zero native C++ bindings are pulled into
 * the V8 isolate. Anything requiring the Node runtime lives in `session.ts`.
 */

/** Name of the httpOnly session cookie carrying the signed JWT. */
export const SESSION_COOKIE = "houbara_session";

/** Name of the (non-httpOnly) UI locale cookie: "en" | "ar". */
export const LOCALE_COOKIE = "houbara_locale";
