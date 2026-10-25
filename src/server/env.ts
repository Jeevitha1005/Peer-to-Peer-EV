import { z } from "zod";

const bool = z.stringbool();
const int = z.coerce.number().int();
const csv = z
  .string()
  .transform((v) => v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
const optionalEmail = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z.email().toLowerCase().optional(),
);

const schema = z.object({
  // App
  APP_BASE_URL: z.url(),
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  DEVELOPER_EMAILS: csv.pipe(z.array(z.email()).min(1)),
  DEV_TOOLS_ENABLED: bool.default(false),
  AUTH_DEV_SHOW_OTP: bool.default(false),

  // Supabase
  DATABASE_URL: z.string().startsWith("postgres", "must be a postgresql:// URL"),
  // Connections per process: the web app uses 5, the worker sets 3 (src/worker/pool.ts) — 8 of the pooler's 15.
  DB_POOL_MAX: int.min(1).max(15).default(5),
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SUPABASE_PHOTO_BUCKET: z.string().min(1).default("listing-photos"),

  // Gmail
  GMAIL_USER: z.email(),
  // Google shows the app password as "abcd efgh ijkl mnop"; accept it with or without spaces.
  GMAIL_APP_PASSWORD: z
    .string()
    .transform((v) => v.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^[a-z]{16}$/i, "must be the 16-letter app password")),
  MAIL_FROM_NAME: z.string().min(1).default("Plugo EV"),

  // Auto-verify from bank emails
  BANK_ALERT_AUTOVERIFY: bool.default(true),
  IMAP_POLL_SECONDS: int.min(5).default(20),
  BANK_SENDER_DOMAINS: csv,
  INBOX_OWNER_PROVIDER_EMAIL: optionalEmail,

  // Booking rules
  PAYMENT_WINDOW_MIN: int.positive().default(15),
  VERIFICATION_TTL_HOURS: int.positive().default(4),
  SLOT_STEP_MIN: int.positive().default(30),
  MAX_DURATION_MIN: int.positive().default(240),
  BOOKING_LEAD_MIN: int.nonnegative().default(10),
  BOOKING_HORIZON_DAYS: int.positive().default(7),

  // Seed
  SEED_CENTER_LAT: z.coerce.number().min(-90).max(90),
  SEED_CENTER_LNG: z.coerce.number().min(-180).max(180),
  // Demo accounts: 2 drivers + 3 providers (one role per email; +aliases of one Gmail work well).
  SEED_USER_EMAIL: z.email(),
  SEED_USER2_EMAIL: z.email(),
  SEED_PROVIDER_EMAIL: z.email(),
  SEED_PROVIDER2_EMAIL: z.email(),
  SEED_PROVIDER3_EMAIL: z.email(),
  // Every demo provider is paid at this one UPI ID (yours), so a real test payment never reaches a stranger.
  SEED_PROVIDER_UPI: z.string().regex(/^[\w.-]+@[\w.-]+$/, "must look like name@bank"),
  /** The name your UPI app shows for SEED_PROVIDER_UPI, so the "check the name" warning matches on demo day. */
  SEED_PROVIDER_UPI_NAME: z.string().trim().min(2).max(80).default("Demo Provider"),
});

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(
      `Invalid or missing environment variables (check .env against .env.example):\n${lines.join("\n")}`,
    );
  }
  return parsed.data;
}

export const env = load();

// Supabase's "Direct" host (db.<ref>.supabase.co) is IPv6-only: on IPv4-only Wi-Fi every DB call fails or times out,
// which shows up as pages that won't load. PLAYBOOK §0/§10: use the Session pooler URI (…pooler.supabase.com:5432).
if (/^db\.[a-z0-9]+\.supabase\.co$/i.test(new URL(env.DATABASE_URL).hostname)) {
  console.warn(
    "WARN env.database_url_direct: DATABASE_URL uses Supabase's IPv6-only Direct host. Copy the Session pooler URI from Supabase → Connect into .env.",
  );
}
