// One line per event. Never pass email bodies, OTPs, passwords or tokens here — ids only.
// Safety net for error messages that slip through (e.g. a Prisma error quoting query values): every string field is
// masked — emails → j***@domain, 12-digit UTRs → ********1234, long random tokens → [token] — and capped at 300 chars.
type Fields = Record<string, string | number | boolean | null | undefined>;

const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const UTR = /\b\d{8}(\d{4})\b/g;
const TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function maskSensitive(value: string): string {
  return value
    .replace(EMAIL, "$1***@$2")
    .replace(UTR, "********$1")
    .replace(TOKEN, (m) => (UUID.test(m) ? m : "[token]")) // ids stay readable; session/action tokens don't
    .slice(0, 300);
}

function write(level: "INFO" | "WARN" | "ERROR", event: string, fields?: Fields) {
  const time = new Date().toISOString().slice(11, 19);
  const safe = fields && Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === "string" ? maskSensitive(v) : v]));
  const extra = safe && Object.keys(safe).length ? ` ${JSON.stringify(safe)}` : "";
  const line = `${time} ${level} ${event}${extra}`;
  if (level === "ERROR") console.error(line);
  else if (level === "WARN") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, fields?: Fields) => write("INFO", event, fields),
  warn: (event: string, fields?: Fields) => write("WARN", event, fields),
  error: (event: string, fields?: Fields) => write("ERROR", event, fields),
};
