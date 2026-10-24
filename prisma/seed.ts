import "dotenv/config";
import { db } from "@/server/db";
import { seedDemoData } from "@/server/dev/seed";

seedDemoData()
  .then((r) => {
    console.log(`seed.done developer=${r.developerId} user=${r.userId ?? "(skipped)"} provider=${r.providerId} listings=${r.listings}`);
    for (const w of r.warnings) console.warn(`seed.warning ${w}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
