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
const MAX_PER_POLL = 200;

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

/** One poll: fetch new messages since imap_last_uid, store + match each. Never throws (errors go to app_state). */
export async function pollInbox(): Promise<{ fetched: number }> {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    logger: false,
  });
  let fetched = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const lastUid = Number(await getAppState("imap_last_uid")) || 0;
      const query = { uid: true, source: true, internalDate: true } as const;
      const messages: { uid: number; source: Buffer; internalDate: Date | null }[] = [];
      const iterator = lastUid
        ? client.fetch(`${lastUid + 1}:*`, query, { uid: true })
        : client.fetch({ since: new Date(Date.now() - FIRST_RUN_DAYS * 24 * 60 * 60_000) }, query);
      for await (const msg of iterator) {
        // "N:*" returns the newest message even when it's older than N, so filter again.
        if (msg.uid > lastUid && msg.source) {
          messages.push({ uid: msg.uid, source: msg.source, internalDate: msg.internalDate ? new Date(msg.internalDate) : null });
        }
      }
      messages.sort((a, b) => a.uid - b.uid);

      let maxUid = lastUid;
      for (const m of messages.slice(0, MAX_PER_POLL)) {
        try {
          await storeMessage(m.uid, m.source, m.internalDate);
        } catch (err) {
          log.warn("bank_alert.message_failed", { uid: m.uid, error: err instanceof Error ? err.message : String(err) });
        }
        maxUid = Math.max(maxUid, m.uid);
        fetched++;
      }
      await setAppState("imap_last_uid", maxUid);
    } finally {
      lock.release();
    }
    await setAppState("imap_last_poll_at", new Date().toISOString());
    await setAppState("imap_last_error", "");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.warn("imap.poll_failed", { error: message });
    await setAppState("imap_last_poll_at", new Date().toISOString()).catch(() => undefined);
    await setAppState("imap_last_error", message.slice(0, 500)).catch(() => undefined);
  } finally {
    await client.logout().catch(() => undefined);
  }
  if (fetched) log.info("imap.polled", { fetched });
  return { fetched };
}
