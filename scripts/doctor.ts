// `pnpm doctor`: demo-day preflight. Read-only checks, one PASS/FAIL line each, with a fix hint.
// Env vars → database → PostGIS → migrations → Gmail SMTP → Gmail IMAP → Supabase Storage bucket → cloudflared.
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { ImapFlow } from "imapflow";
import pg from "pg";

let failures = 0;
function report(ok: boolean, name: string, detail: string, fix?: string) {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(18)} ${detail}`);
  if (!ok && fix) console.log(`      ↳ fix: ${fix}`);
}
const reason = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n").filter(Boolean).at(-1)!.slice(0, 160);
const withTimeout = <T>(p: Promise<T>, ms: number, what: string) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000} s`)), ms))]);

async function main() {
  // 1. Env vars (the same Zod schema the app uses).
  let env: typeof import("@/server/env").env;
  try {
    ({ env } = await import("@/server/env"));
    report(true, "env vars", ".env parsed and valid");
  } catch (err) {
    report(false, "env vars", reason(err), "compare .env with .env.example; every variable there must be set");
    console.log("\nStopping: the other checks need valid env vars.");
    process.exit(1);
  }
  const direct = /^db\.[a-z0-9]+\.supabase\.co$/i.test(new URL(env.DATABASE_URL).hostname);
  const dbFix = direct
    ? "DATABASE_URL uses the IPv6-only Direct host: paste the Session pooler URI (Supabase → Connect) into .env"
    : "check the password, un-pause the Supabase project, or try a mobile hotspot";

  // 2–4. Database, PostGIS, migrations.
  const client = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10_000 });
  let dbOk = false;
  try {
    const started = Date.now();
    await withTimeout(client.connect(), 12_000, "database connect");
    await client.query("select 1");
    dbOk = true;
    report(true, "database", `connected in ${Date.now() - started} ms${direct ? " (Direct host: works on this network only)" : ""}`);
  } catch (err) {
    report(false, "database", reason(err), dbFix);
  }
  if (dbOk) {
    try {
      const ext = await client.query<{ extname: string; extversion: string }>(
        "select extname, extversion from pg_extension where extname in ('postgis', 'btree_gist')",
      );
      const names = ext.rows.map((r) => `${r.extname} ${r.extversion}`);
      const ok = ext.rows.some((r) => r.extname === "postgis") && ext.rows.some((r) => r.extname === "btree_gist");
      report(ok, "postgis", names.join(", ") || "not installed", "Supabase → Database → Extensions: enable postgis and btree_gist");
    } catch (err) {
      report(false, "postgis", reason(err), "Supabase → Database → Extensions: enable postgis and btree_gist");
    }
    try {
      const applied = new Set(
        (await client.query<{ migration_name: string }>("select migration_name from _prisma_migrations where finished_at is not null")).rows.map(
          (r) => r.migration_name,
        ),
      );
      const pending = readdirSync("prisma/migrations", { withFileTypes: true })
        .filter((d) => d.isDirectory() && !applied.has(d.name))
        .map((d) => d.name);
      report(pending.length === 0, "migrations", pending.length ? `pending: ${pending.join(", ")}` : `all ${applied.size} applied`, "run pnpm prisma migrate deploy");
    } catch (err) {
      report(false, "migrations", reason(err), "run pnpm prisma migrate deploy");
    }
  } else {
    report(false, "postgis", "skipped (no database)");
    report(false, "migrations", "skipped (no database)");
  }
  await client.end().catch(() => undefined);

  // 5. Gmail SMTP login (no email is sent).
  try {
    const { verifyMail } = await import("@/server/email/mailer");
    await withTimeout(verifyMail(), 20_000, "SMTP login");
    report(true, "gmail smtp", `logged in as ${env.GMAIL_USER}`);
  } catch (err) {
    const msg = reason(err);
    report(
      false,
      "gmail smtp",
      msg,
      /535|Invalid login|Username and Password/i.test(msg)
        ? "Gmail login failed — check GMAIL_APP_PASSWORD (16 letters, 2-Step Verification on)"
        : "port 465 may be blocked on this network; try a mobile hotspot",
    );
  }

  // 6. Gmail IMAP login.
  const imap = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
  });
  imap.on("error", () => undefined);
  try {
    await withTimeout(imap.connect(), 20_000, "IMAP login");
    report(true, "gmail imap", `logged in as ${env.GMAIL_USER}`);
  } catch (err) {
    const { imapErrorMessage } = await import("@/server/bank-alerts/imap");
    report(false, "gmail imap", imapErrorMessage(err), "check GMAIL_APP_PASSWORD; IMAP must be enabled; port 993 may be blocked (try a hotspot)");
  } finally {
    await imap.logout().catch(() => imap.close());
  }

  // 7. Supabase Storage bucket.
  try {
    const storage = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage;
    const { data, error } = await withTimeout(storage.getBucket(env.SUPABASE_PHOTO_BUCKET), 15_000, "Storage");
    if (error || !data) throw new Error(error?.message ?? "bucket not found");
    report(data.public, "storage bucket", `${data.name} (${data.public ? "public" : "PRIVATE"})`, "Supabase → Storage: set the bucket to Public");
  } catch (err) {
    report(false, "storage bucket", reason(err), `create a Public bucket "${env.SUPABASE_PHOTO_BUCKET}" in Supabase → Storage; check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY`);
  }

  // 8. cloudflared on PATH (needed for pnpm demo / pnpm tunnel).
  const cf = spawnSync("cloudflared", ["--version"], { encoding: "utf8", timeout: 10_000, shell: process.platform === "win32" });
  report(
    cf.status === 0,
    "cloudflared",
    cf.status === 0 ? (cf.stdout || cf.stderr).trim().split("\n")[0]! : "not found on PATH",
    "Windows: winget install --id Cloudflare.cloudflared · macOS: brew install cloudflared",
  );

  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed. Ready for pnpm demo.");
  process.exit(failures ? 1 : 0);
}

void main();
