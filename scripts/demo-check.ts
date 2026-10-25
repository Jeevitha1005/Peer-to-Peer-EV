// `pnpm demo:check`: run while `pnpm demo` is up. Doctor (env, DB, Gmail, Storage, cloudflared) + the demo data,
// the worker heartbeat (< 30 s) and the public tunnel URL, then one READY / NOT READY banner.
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { getAppState } from "@/server/app-state";
import { completenessOf } from "@/lib/listing-completeness";
import { db } from "@/server/db";
import { DEMO_EXPECTED } from "@/server/dev/seed";
import { env } from "@/server/env";

let problems = 0;
function report(ok: boolean, name: string, detail: string, fix?: string) {
  if (!ok) problems++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(22)} ${detail}`);
  if (!ok && fix) console.log(`      ↳ fix: ${fix}`);
}

async function main() {
  console.log("── doctor ──");
  const doctor = spawnSync("pnpm -s run doctor", { stdio: "inherit", shell: true });
  if (doctor.status !== 0) problems++;

  console.log("\n── demo data ──");
  const emails = [env.SEED_USER_EMAIL, env.SEED_USER2_EMAIL, env.SEED_PROVIDER_EMAIL, env.SEED_PROVIDER2_EMAIL, env.SEED_PROVIDER3_EMAIL, env.DEVELOPER_EMAILS[0]!];
  const accounts = await db.user.findMany({ where: { email: { in: emails.map((e) => e.toLowerCase()) } }, select: { role: true } });
  const roles = { USER: 0, PROVIDER: 0, DEVELOPER: 0 };
  for (const a of accounts) roles[a.role]++;
  report(roles.USER === 2 && roles.PROVIDER === 3 && roles.DEVELOPER === 1, "accounts", `${roles.USER} users, ${roles.PROVIDER} providers, ${roles.DEVELOPER} developer`, "pnpm demo:reset");

  const listings = await db.listing.findMany({
    where: { title: { in: [...DEMO_EXPECTED.titles] }, isActive: true },
    select: { buildingName: true, addressLine: true, city: true, state: true, pincode: true, lat: true, lng: true, photos: { select: { kind: true } } },
  });
  const complete = listings.filter((l) => completenessOf(l).complete).length;
  report(complete === DEMO_EXPECTED.listings, "listings", `${complete}/${DEMO_EXPECTED.listings} live and complete (address + photos)`, "pnpm demo:reset");

  const completed = await db.booking.count({ where: { reference: { in: [...DEMO_EXPECTED.completedRefs] }, status: "COMPLETED", review: { isNot: null } } });
  report(completed === DEMO_EXPECTED.completedRefs.length, "rated past bookings", `${completed}/${DEMO_EXPECTED.completedRefs.length} completed with a rating`, "pnpm demo:reset");

  const pending = await db.booking.findUnique({ where: { reference: DEMO_EXPECTED.pendingRef }, select: { status: true, verificationExpiresAt: true } });
  const pendingOk = pending?.status === "PENDING_VERIFICATION" && (pending.verificationExpiresAt?.getTime() ?? 0) > Date.now() + 30 * 60_000;
  report(pendingOk, "payment to check", pending ? `${DEMO_EXPECTED.pendingRef} is ${pending.status}` : "missing", "pnpm demo:reset (it expires 4 h after seeding)");

  const simulated = await db.bankAlert.count({ where: { source: "SIMULATED" } });
  report(simulated === 0, "no simulated alerts", `${simulated} simulated alert(s)`, "pnpm demo:reset");

  console.log("\n── running demo ──");
  const heartbeat = await getAppState("worker_heartbeat_at");
  const age = typeof heartbeat === "string" ? Math.round((Date.now() - Date.parse(heartbeat)) / 1000) : null;
  report(age !== null && age < 30, "worker heartbeat", age === null ? "never seen" : `${age}s ago`, "start it with pnpm demo (or pnpm worker)");

  const tunnel = await getAppState("public_base_url");
  const t = tunnel && typeof tunnel === "object" && !Array.isArray(tunnel) ? (tunnel as { url?: unknown; heartbeatAt?: unknown }) : null;
  const fresh = typeof t?.heartbeatAt === "string" && Date.now() - Date.parse(t.heartbeatAt) < 3 * 60_000;
  const url = typeof t?.url === "string" ? t.url : null;
  report(Boolean(url && fresh && url.startsWith("https://")), "tunnel URL", url ? `${url}${fresh ? "" : " (stale)"}` : "not set", "pnpm demo prints it; if not, see PLAYBOOK §10 (tunnel won't start)");

  const banner = problems === 0 ? "READY — open the tunnel URL on the projector and the phones" : `NOT READY — ${problems} problem(s) above`;
  const line = "═".repeat(banner.length + 4);
  console.log(`\n╔${line}╗\n║  ${banner}  ║\n╚${line}╝`);
  process.exitCode = problems === 0 ? 0 : 1;
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
