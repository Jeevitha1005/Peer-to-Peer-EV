// One line per event. Never pass email bodies, OTPs, passwords or tokens here — ids only.
type Fields = Record<string, string | number | boolean | null | undefined>;

function write(level: "INFO" | "WARN" | "ERROR", event: string, fields?: Fields) {
  const time = new Date().toISOString().slice(11, 19);
  const extra = fields && Object.keys(fields).length ? ` ${JSON.stringify(fields)}` : "";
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
