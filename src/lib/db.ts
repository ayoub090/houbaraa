/**
 * Prisma Client singleton.
 *
 * In Next.js dev, module hot-reload would otherwise spawn a new PrismaClient
 * (and a new connection pool) on every edit, exhausting Postgres connections.
 * We cache the instance on `globalThis` so HMR reuses one pool. In production
 * a single instance is created per server process.
 */
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
