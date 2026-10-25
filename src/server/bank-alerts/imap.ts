// Gmail IMAP reader (ARCHITECTURE §8.3 "Worker IMAP loop"). Called by the worker every IMAP_POLL_SECONDS.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { getAppState, setAppState } from "@/server/app-state";
import { matchAlert } from "@/server/bank-alerts/matcher";
import { parseBankAlert } from "@/server/bank-alerts/parser";
import { computeTrust, dmarcPassed, domainOf, isBankDomain } from "@/server/bank-alerts/trust";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { log } from "@/server/log";

const FIRST_RUN_DAYS = 2;
/** Never download more than this per poll; the rest is picked up on the next poll (imap_last_uid moves forward). */
const MAX_PER_POLL = 50;

/** What a developer (and /dev status) should read in app_state.imap_last_error. */
export function imapErrorMessage(err: unknown): string {
  const e = (err ?? {}) as { authenticationFailed?: boolean; code?: string; responseText?: string; message?: string; name?: string };
  const text = `${e.name ?? ""} ${e.code ?? ""} ${e.responseText ?? ""} ${e.message ?? ""}`;
  if (e.authenticationFailed || /AUTHENTICATIONFAILED|Invalid credentials|Application-specific password/i.test(text)) {
    return "Gmail login failed — check app password";
  }
  if (/AbortError|aborted/i.test(text)) return "IMAP poll took longer than 60 s and was stopped — will retry";
  if (/ENOTFOUND|EAI_AGAIN/.test(text)) return "Can't reach Gmail — check the internet connection";
  if (/ETIMEDOUT|timeout|timed out/i.test(text)) return "Gmail IMAP timed out — the network may block port 993; try a mobile hotspot";
  if (/ECONNRESET|ECONNREFUSED|EPIPE|NoConnection|Connection not available|closed/i.test(text)) return "Lost the connection to Gmail — retrying";
  return `Gmail IMAP error: ${(e.message ?? "unknown").split("\n")[0]!.slice(0, 120)}`;
}

/** First header line with this key (top = added last = Gmail's own), value only, unfolded. */
function topHeader(lines: readonly { key: string; line: string }[], key: string): string | null {
  const hit = lines.find((h) => h.key === key);
  return hit ? hit.line.slice(hit.line.indexOf(":") + 1).replace(/\s+/g, " ").trim() : null;
}

async function storeMessage(uid: number, source: Buffer, internalDate: Date | null): Promise<void> {
  const mail = await simpleParser(source);
  const messageId = mail.messageId ?? `imap-uid-${uid}@${env.GMAIL_USER}`;
  if (await db.bankAlert.findUnique({ where: { messageId }, select: { id: true } })) return;

  const fromAddress = mail.from?.value[0]?.address?.toLowerCase() ?? null;
  if (fromAddress === env.GMAIL_USER.toLowerCase()) return; // our own outgoing mail (OTPs to +user addresses etc.)

  const fromDomain = domainOf(fromAddress);
  const dmarcPass = dmarcPassed(topHeader(mail.headerLines, "authentication-results"));
  const forwardedFor = topHeader(mail.headerLines, "x-forwarded-for");
  // A manual forward comes from the inbox's base address even when the provider logs in as base+tag@….
  const [fromLocal, fromHost] = fromAddress ? [fromAddress.slice(0, fromAddress.lastIndexOf("@")).split("+")[0], fromDomain] : [null, null];
  const fromIsProvider =
    fromLocal && fromHost
      ? Boolean(
          await db.user.findFirst({
            where: {
              role: "PROVIDER",
              OR: [{ email: `${fromLocal}@${fromHost}` }, { email: { startsWith: `${fromLocal}+`, endsWith: `@${fromHost}` } }],
            },
            select: { id: true },
          }),
        )
      : false;

  const parsed = parseBankAlert({ text: mail.text, html: typeof mail.html === "string" ? mail.html : null });

  // Privacy: GMAIL_USER may be a personal inbox (Mode A). Keep only mail that could prove a payment:
  // a listed bank domain, a provider, a Gmail auto-forward, or text that reads like a credit alert with a UTR.
  // Unlisted bank domains still land here (as UNTRUSTED) so /dev/alerts can show why they didn't match.
  const relevant =
    isBankDomain(fromDomain, env.BANK_SENDER_DOMAINS) || fromIsProvider || Boolean(forwardedFor) || (parsed.isCredit && parsed.utrCandidates.length > 0);
  if (!relevant) return;

  const alert = await db.bankAlert.create({
    data: {
      source: "GMAIL_IMAP",
      messageId,
      imapUid: uid,
      fromAddress,
      subject: mail.subject?.slice(0, 300) ?? null,
      receivedAt: mail.date ?? internalDate ?? new Date(),
      dmarcPass,
      fromDomain,
      forwardedFor,
      trust: computeTrust({ dmarcPass, fromDomain, fromIsProvider, forwardedFor, bankDomains: env.BANK_SENDER_DOMAINS }),
      isCredit: parsed.isCredit,
      amountPaise: parsed.amountPaise,
      utrCandidates: parsed.utrCandidates,
      accountLast4: parsed.accountLast4,
      parseStatus: parsed.parseStatus,
      textExcerpt: parsed.text.slice(0, 2000),
    },
  });
  log.info("bank_alert.stored", { alertId: alert.id, trust: alert.trust, parse: alert.parseStatus });
  await matchAlert(alert.id);
}

/**
 * One poll: fetch up to MAX_PER_POLL new messages since imap_last_uid, store + match each.
 * Never throws: errors go to app_state.imap_last_error as a human message and `ok: false` tells the worker to back off.
 * `signal` (the worker's 60 s limit or shutdown) closes the connection mid-poll.
 */
export async function pollInbox(signal?: AbortSignal): Promise<{ ok: boolean; fetched: number; error?: string }> {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
  });
  const onAbort = () => client.close();
  signal?.addEventListener("abort", onAbort, { once: true });
  // Without a listener an "error" event (e.g. socket reset) would crash the worker.
  client.on("error", (err: unknown) => log.warn("imap.client_error", { message: imapErrorMessage(err) }));
  let fetched = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const lastUid = Number(await getAppState("imap_last_uid")) || 0;
      // Ask for UIDs first, then download only the oldest MAX_PER_POLL of them.
      const found = lastUid
        ? await client.search({ uid: `${lastUid + 1}:*` }, { uid: true })
        : await client.search({ since: new Date(Date.now() - FIRST_RUN_DAYS * 24 * 60 * 60_000) }, { uid: true });
      // "N:*" returns the newest message even when it's older than N, so filter again.
      const uids = (found || []).filter((uid) => uid > lastUid).sort((a, b) => a - b).slice(0, MAX_PER_POLL);

      let maxUid = lastUid;
      if (uids.length > 0) {
        const query = { uid: true, source: true, internalDate: true } as const;
        for await (const msg of client.fetch(uids.join(","), query, { uid: true })) {
          if (signal?.aborted) break;
          // One bad email (parse error, odd encoding) is logged and skipped; it never stops the batch.
          try {
            if (msg.source) await storeMessage(msg.uid, msg.source, msg.internalDate ? new Date(msg.internalDate) : null);
          } catch (err) {
            log.warn("bank_alert.message_failed", { uid: msg.uid, error: (err instanceof Error ? err.message : String(err)).slice(0, 200) });
          }
          maxUid = Math.max(maxUid, msg.uid);
          fetched++;
        }
      }
      if (maxUid > lastUid) await setAppState("imap_last_uid", maxUid);
    } finally {
      lock.release();
    }
    await setAppState("imap_last_poll_at", new Date().toISOString());
    await setAppState("imap_last_error", "");
    if (fetched) log.info("imap.polled", { fetched });
    return { ok: true, fetched };
  } catch (err) {
    const message = imapErrorMessage(signal?.aborted ? { name: "AbortError" } : err);
    log.warn("imap.poll_failed", { message, code: (err as { code?: string } | null)?.code ?? null });
    await setAppState("imap_last_poll_at", new Date().toISOString()).catch(() => undefined);
    await setAppState("imap_last_error", message).catch(() => undefined);
    return { ok: false, fetched, error: message };
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await client.logout().catch(() => client.close());
  }
}
