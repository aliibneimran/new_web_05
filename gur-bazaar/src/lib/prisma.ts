import { PrismaClient } from "@prisma/client";
import "server-only";

/**
 * Prisma singleton — survives Next.js hot reloads in dev and reuses a single
 * connection pool per serverless instance on Vercel.
 *
 * Reads DATABASE_URL (Supabase Transaction Pooler, ?pgbouncer=true).
 * Migrations/seed use DIRECT_URL via the `directUrl` in schema.prisma.
 */

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** True when DATABASE_URL is a usable PostgreSQL URL — demo mode otherwise. */
export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  // A wrong-protocol URL (e.g. SQLite `file:` injected by a host) must not
  // route traffic into Prisma — degrade to the demo fallback instead.
  return url.startsWith("postgresql://") || url.startsWith("postgres://");
}

/** Wraps a DB-dependent handler: returns `fallback` when the database is not configured. */
export async function withDb<T>(handler: () => Promise<T>, fallback: T): Promise<T> {
  if (!isDatabaseConfigured()) return fallback;
  try {
    return await handler();
  } catch (error) {
    console.error("[prisma] query failed:", error);
    throw error;
  }
}

/**
 * Execute a unit of work atomically — all order creation, inventory deduction
 * and referral settlements MUST go through prisma.$transaction.
 */
export async function dbTransaction<T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => fn(tx as unknown as PrismaClient), {
    timeout: 15000,
    maxWait: 5000,
  });
}
