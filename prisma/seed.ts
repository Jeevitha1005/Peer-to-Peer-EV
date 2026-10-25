import "dotenv/config";
import { db } from "@/server/db";
import { seedDemoData } from "@/server/dev/seed";

seedDemoData()
  .then((r) => {
    console.log(`seed.done listings=${r.listings} completed_bookings=${r.completedBookings} payments_to_check=${r.pendingVerification}`);
    for (const w of r.warnings) console.warn(`seed.warning ${w}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
