import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";

function createClient() {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: env.DATABASE_URL,
      // 5 for the web app, 3 for the worker (DB_POOL_MAX), within the Supabase session pooler's limit.
      max: env.DB_POOL_MAX,
      // Fail fast instead of hanging until the tunnel times out; drop idle sockets before the pooler does.
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
    }),
    // Prisma's 5 s default is tight for ~8 round trips to a Supabase region abroad (e.g. UTR submit).
    transactionOptions: { maxWait: 5_000, timeout: 15_000 },
  });
}

// One client per process, also across hot reloads in dev, so we don't exhaust the pooler.
const globalForDb = globalThis as unknown as { db?: ReturnType<typeof createClient> };

export const db = globalForDb.db ?? createClient();

globalForDb.db = db;
