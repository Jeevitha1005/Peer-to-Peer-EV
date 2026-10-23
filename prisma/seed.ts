import "dotenv/config";
import { ConnectorType, Role } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { approxCoord } from "@/lib/geo";

// Offsets in km (north, east) from SEED_CENTER: 0.5–3 km away in different directions.
const LISTINGS = [
  {
    title: "Green Villa Home Charger",
    description: "Wall-mounted Type 2 charger in a covered driveway. Quiet lane, easy to reverse in.",
    connectorTypes: [ConnectorType.TYPE2],
    powerWatts: 7400,
    pricePerHourPaise: 12000,
    offsetKm: [0.4, 0.3],
    landmark: "Opposite the park gate",
  },
  {
    title: "Corner Bakery 15A Socket",
    description: "Standard 15A socket next to the bakery's parking bay. Grab a coffee while you charge.",
    connectorTypes: [ConnectorType.SOCKET_15A],
    powerWatts: 3300,
    pricePerHourPaise: 4000,
    offsetKm: [-0.8, 0.6],
    landmark: "Next to the bakery",
  },
  {
    title: "Tech Park Fast Charger",
    description: "CCS2 DC fast charger in the visitor parking of a tech park. Security will guide you.",
    connectorTypes: [ConnectorType.CCS2, ConnectorType.TYPE2],
    powerWatts: 30000,
    pricePerHourPaise: 15000,
    offsetKm: [1.6, -1.2],
    landmark: "Visitor parking, gate 2",
  },
  {
    title: "Apartment Basement Spot",
    description: "Reserved basement parking with a Bharat AC001 point. Covered and well lit.",
    connectorTypes: [ConnectorType.BHARAT_AC001, ConnectorType.SOCKET_15A],
    powerWatts: 3300,
    pricePerHourPaise: 6000,
    offsetKm: [-1.9, -1.4],
    landmark: "Block B basement",
  },
  {
    title: "Lake View Garage Charger",
    description: "Private garage with a 7.4 kW Type 2 wallbox. Five minutes' walk from the lake.",
    connectorTypes: [ConnectorType.TYPE2],
    powerWatts: 7400,
    pricePerHourPaise: 10000,
    offsetKm: [2.4, 1.5],
    landmark: "Near the lake walking path",
  },
  {
    title: "Clinic Car Park CHAdeMO",
    description: "CHAdeMO and CCS2 charger in a clinic's car park. Available all day, every day.",
    connectorTypes: [ConnectorType.CHADEMO, ConnectorType.CCS2],
    powerWatts: 25000,
    pricePerHourPaise: 13000,
    offsetKm: [-0.6, -2.8],
    landmark: "Behind the clinic",
  },
];

const KM_PER_DEG_LAT = 111.32;

async function upsertUser(email: string, role: Role, data: { fullName: string; city?: string; upiVpa?: string; upiPayeeName?: string }) {
  const lower = email.toLowerCase();
  return db.user.upsert({ where: { email: lower }, update: { role, ...data }, create: { email: lower, role, ...data } });
}

async function main() {
  const city = "Bengaluru";
  const developer = await upsertUser(env.DEVELOPER_EMAILS[0], Role.DEVELOPER, { fullName: "Jeev Developer" });
  const user = await upsertUser(env.SEED_USER_EMAIL, Role.USER, { fullName: "Demo Driver", city });
  const provider = await upsertUser(env.SEED_PROVIDER_EMAIL, Role.PROVIDER, {
    fullName: "Demo Provider",
    city,
    upiVpa: env.SEED_PROVIDER_UPI,
    upiPayeeName: "Demo Provider",
  });

  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((env.SEED_CENTER_LAT * Math.PI) / 180);

  for (const [i, l] of LISTINGS.entries()) {
    const lat = env.SEED_CENTER_LAT + l.offsetKm[0] / KM_PER_DEG_LAT;
    const lng = env.SEED_CENTER_LNG + l.offsetKm[1] / kmPerDegLng;
    const data = {
      providerId: provider.id,
      title: l.title,
      description: l.description,
      addressLine: `${12 + i * 7}, ${i + 3}th Cross Road`,
      landmark: l.landmark,
      city,
      pincode: "560038",
      lat,
      lng,
      approxLat: approxCoord(lat),
      approxLng: approxCoord(lng),
      connectorTypes: l.connectorTypes,
      powerWatts: l.powerWatts,
      pricePerHourPaise: l.pricePerHourPaise,
      openMinute: 7 * 60,
      closeMinute: 22 * 60,
      openDays: [1, 2, 3, 4, 5, 6, 7],
      accessInstructions: "Ring the bell at the gate and mention your Jeev booking reference.",
      isActive: true,
    };
    const existing = await db.listing.findFirst({ where: { providerId: provider.id, title: l.title }, select: { id: true } });
    if (existing) await db.listing.update({ where: { id: existing.id }, data });
    else await db.listing.create({ data });
  }

  console.log(`seed.done developer=${developer.id} user=${user.id} provider=${provider.id} listings=${LISTINGS.length}`);
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
