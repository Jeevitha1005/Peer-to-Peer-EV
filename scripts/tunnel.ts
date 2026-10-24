// Public demo URL (ARCHITECTURE §14): runs a Cloudflare quick tunnel to the local app, stores the URL in
// app_state.public_base_url (so emails link to it), prints a terminal QR code, and clears it on exit.
// Usage: pnpm tunnel            (part of pnpm demo)
//        pnpm tunnel --http2    (if the default QUIC protocol is blocked on this network)
import "dotenv/config";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import qrcode from "qrcode-terminal";
import { clearAppState, setAppState } from "@/server/app-state";
import { db } from "@/server/db";
import { log } from "@/server/log";

const PORT = process.env.PORT ?? "3000";
const HEARTBEAT_MS = 60_000;
const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

if (existsSync(join(homedir(), ".cloudflared", "config.yaml"))) {
  console.warn("! ~/.cloudflared/config.yaml exists — quick tunnels can fail with it. Rename it if the tunnel won't start.");
}

const args = ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`];
if (process.argv.includes("--http2")) args.push("--protocol", "http2");
const child = spawn("cloudflared", args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

let publicUrl: string | null = null;
let heartbeat: NodeJS.Timeout | null = null;
let shuttingDown = false;

/** { url, heartbeatAt } — getPublicBaseUrl ignores it once the heartbeat is stale (crash, sleep, kill -9). */
const publish = (url: string) => setAppState("public_base_url", { url, heartbeatAt: new Date().toISOString() });

async function announce(url: string) {
  publicUrl = url;
  await publish(url);
  heartbeat = setInterval(() => void publish(url).catch((err: unknown) => log.warn("tunnel.heartbeat_failed", { error: String(err) })), HEARTBEAT_MS);
  console.log(`\n  Plugo is public at ${url}\n  Emails now link here. Scan to open on a phone:\n`);
  qrcode.generate(url, { small: true });
  log.info("tunnel.ready", { url });
}

function onOutput(chunk: Buffer) {
  if (publicUrl) return;
  const match = chunk.toString().match(URL_RE);
  if (match) void announce(match[0]).catch((err: unknown) => log.error("tunnel.publish_failed", { error: String(err) }));
}
child.stdout.on("data", onOutput);
child.stderr.on("data", onOutput);

const slow = setTimeout(() => {
  if (!publicUrl) console.warn("! No tunnel URL after 45 s. Try `pnpm tunnel --http2`, or switch to a mobile hotspot (some Wi-Fi blocks port 7844).");
}, 45_000);

async function shutdown(code: number) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(slow);
  if (heartbeat) clearInterval(heartbeat);
  child.kill();
  try {
    await clearAppState("public_base_url");
    log.info("tunnel.closed", { url: publicUrl });
  } catch (err) {
    log.warn("tunnel.clear_failed", { error: String(err) });
  }
  await db.$disconnect().catch(() => undefined);
  process.exit(code);
}

child.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "ENOENT") {
    console.error("cloudflared is not installed or not on PATH. Windows: winget install --id Cloudflare.cloudflared · macOS: brew install cloudflared");
  } else {
    console.error(`cloudflared failed to start: ${err.message}`);
  }
  void shutdown(1);
});
child.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`cloudflared exited (code ${code}).`);
    void shutdown(code ?? 1);
  }
});
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
