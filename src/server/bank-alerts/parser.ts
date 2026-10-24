// Pure bank-alert parser (ARCHITECTURE §8.3). Text in, fields out — no DB, no env. Tested by tests/bank-alert-parser.test.ts.

export type ParseStatusName = "PARSED" | "NOT_CREDIT" | "NO_UTR" | "NO_AMOUNT";

export type ParsedAlert = {
  text: string;
  isCredit: boolean;
  amountPaise: number | null;
  utrCandidates: string[];
  accountLast4: string | null;
  parseStatus: ParseStatusName;
};

const CREDIT = /\b(credited|received|deposited|has been added)\b/i;
const DEBIT = /\b(debited|spent|sent|paid to)\b/i;
const AMOUNT = /(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/gi;
const UTR = /(?<!\d)\d{12}(?!\d)/g;
const UTR_KEYWORD = /UPI|Ref|RRN|UTR|reference|txn/gi;
const ACCOUNT = /(?:a\/c|acct|account)[^0-9]{0,15}[Xx*]+(\d{3,4})/i;
const KEYWORD_WINDOW = 40;

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };

/** Strip an HTML email to plain text: drop style/script, turn tags into spaces, decode entities (incl. &#8377; ₹). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+|#39);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}

/** "1,250.50" → 125050 without floating point. */
function toPaise(amount: string): number {
  const [rupees, paise = ""] = amount.replace(/,/g, "").split(".");
  return Number(rupees) * 100 + Number((paise + "00").slice(0, 2));
}

export function parseBankAlert(input: { text?: string | null; html?: string | null }): ParsedAlert {
  const raw = input.text?.trim() ? input.text : input.html ? htmlToText(input.html) : "";
  const text = raw.replace(/\s+/g, " ").trim();

  // A credit word must appear before any debit word ("debited … and credited to beneficiary" is a debit).
  const creditAt = text.search(CREDIT);
  const debitAt = text.search(DEBIT);
  const isCredit = creditAt >= 0 && (debitAt < 0 || creditAt < debitAt);

  // The amount closest to the credit word (so "Available balance Rs …" later in the text loses).
  let amountPaise: number | null = null;
  let bestDistance = Infinity;
  for (const m of text.matchAll(AMOUNT)) {
    const distance = creditAt >= 0 ? Math.abs((m.index ?? 0) - creditAt) : m.index ?? 0;
    if (distance < bestDistance) {
      bestDistance = distance;
      amountPaise = toPaise(m[1] ?? "0");
    }
  }

  // Every standalone 12-digit number; the ones right after UPI/Ref/RRN/UTR/reference/txn come first.
  const keywordEnds = [...text.matchAll(UTR_KEYWORD)].map((m) => (m.index ?? 0) + m[0].length);
  const preferred: string[] = [];
  const others: string[] = [];
  for (const m of text.matchAll(UTR)) {
    const at = m.index ?? 0;
    const near = keywordEnds.some((end) => at >= end && at - end <= KEYWORD_WINDOW);
    (near ? preferred : others).push(m[0]);
  }
  const utrCandidates = [...new Set([...preferred, ...others])];

  const accountLast4 = text.match(ACCOUNT)?.[1] ?? null;

  const parseStatus: ParseStatusName = !isCredit ? "NOT_CREDIT" : utrCandidates.length === 0 ? "NO_UTR" : amountPaise === null ? "NO_AMOUNT" : "PARSED";
  return { text, isCredit, amountPaise, utrCandidates, accountLast4, parseStatus };
}
