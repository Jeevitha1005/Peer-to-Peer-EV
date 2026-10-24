import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";

function createClient() {
  return new PrismaClient({
    // Fail fast (instead of hanging until the tunnel times out) and keep pooled sockets alive on flaky networks.
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL, max: 5, connectionTimeoutMillis: 10_000, keepAlive: true }),
    // Prisma's 5 s default is tight for ~8 round trips to a Supabase region abroad (e.g. UTR submit).
    transactionOptions: { maxWait: 5_000, timeout: 15_000 },
  });
}

// Reuse one client across hot reloads in dev so we don't exhaust the pooler.
const globalForDb = globalThis as unknown as { db?: ReturnType<typeof createClient> };

export const db = globalForDb.db ?? createClient();

if (process.env.NODE_ENV !== "production") globalForDb.db = db;
