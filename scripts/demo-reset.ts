// `pnpm demo:reset [--yes]`: back to the demo-perfect state before a viva or rehearsal.
// Deletes every booking, payment, bank alert, report, review and outbox row, plus sessions created after the last
// seed (logins from a rehearsal), then re-runs the seed. Users and listings are kept (the seed upserts them).
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { getAppState } from "@/server/app-state";
import { db } from "@/server/db";
import { seedDemoData } from "@/server/dev/seed";

async function confirm(): Promise<boolean> {
  if (process.argv.includes("--yes")) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("This deletes all bookings, payments, bank alerts, reports and emails in the database.\nType RESET to continue: ");
  rl.close();
  return answer.trim() === "RESET";
}

async function main() {
  if (!(await confirm())) {
    console.log("Cancelled. Nothing was changed.");
    return;
  }
  const seededAt = await getAppState("demo_seeded_at");
  // TRUNCATE also skips the append-only trigger on booking_events, which is what a demo reset needs.
  await db.$executeRaw`TRUNCATE TABLE reviews, provider_reports, booking_events, action_tokens, email_outbox, payments, bank_alerts, bookings`;
  const sessions =
    typeof seededAt === "string" ? (await db.session.deleteMany({ where: { createdAt: { gt: new Date(seededAt) } } })).count : 0;
  console.log(`Cleared bookings, payments, alerts, reports, reviews and emails; removed ${sessions} session(s) created after the last seed.`);

  const r = await seedDemoData();
  console.log(`Seeded ${r.listings} listings, ${r.completedBookings} completed bookings with ratings, ${r.pendingVerification} payment to check.`);
  for (const w of r.warnings) console.warn(`! ${w}`);
  console.log("\nNext: pnpm demo, then pnpm demo:check. Log in to the User, Provider and Developer browser profiles after this reset.");
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
