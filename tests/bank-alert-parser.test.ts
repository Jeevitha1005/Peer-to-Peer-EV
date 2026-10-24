import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBankAlert } from "@/server/bank-alerts/parser";
import { forwardedForIncludes, sameInbox } from "@/server/bank-alerts/trust";

// Checkpoint test #2 (PLAYBOOK §2.1). Fixtures are made-up sample texts with fake UTRs (4000000000xx).
const fixture = (name: string) => readFileSync(new URL(`./fixtures/alerts/${name}.txt`, import.meta.url), "utf8");
const parse = (name: string) => parseBankAlert({ text: fixture(name) });

describe("bank alert parser", () => {
  it('reads a "Rs." credit with "UPI transaction reference number"', () => {
    const r = parse("credit-rs");
    expect(r.parseStatus).toBe("PARSED");
    expect(r.isCredit).toBe(true);
    expect(r.amountPaise).toBe(18000);
    expect(r.utrCandidates[0]).toBe("400000000001");
    expect(r.accountLast4).toBe("4321");
  });

  it('reads an "INR" credit with "Ref No", ranks it above a 12-digit phone number, ignores the balance', () => {
    const r = parse("credit-inr");
    expect(r.parseStatus).toBe("PARSED");
    expect(r.amountPaise).toBe(125050);
    expect(r.utrCandidates).toEqual(["400000000002", "180012345678"]);
    expect(r.accountLast4).toBe("5678");
  });

  it('reads a "₹" credit with "UPI/…/" and picks the amount nearest "credited"', () => {
    const r = parse("credit-rupee");
    expect(r.parseStatus).toBe("PARSED");
    expect(r.amountPaise).toBe(4000);
    expect(r.utrCandidates[0]).toBe("400000000003");
    expect(r.accountLast4).toBe("9012");
  });

  it("marks a debit alert NOT_CREDIT", () => {
    const r = parse("debit");
    expect(r.isCredit).toBe(false);
    expect(r.parseStatus).toBe("NOT_CREDIT");
  });

  it("marks a credit with no 12-digit number NO_UTR", () => {
    const r = parse("no-utr");
    expect(r.isCredit).toBe(true);
    expect(r.utrCandidates).toEqual([]);
    expect(r.parseStatus).toBe("NO_UTR");
  });

  it("parses the bank text inside a forwarded email", () => {
    const r = parse("forwarded");
    expect(r.parseStatus).toBe("PARSED");
    expect(r.amountPaise).toBe(18000);
    expect(r.utrCandidates).toEqual(["400000000005"]);
  });

  it("provider binding treats plus-aliases as the same inbox, and nothing else", () => {
    expect(sameInbox("you@gmail.com", "You+provider@gmail.com")).toBe(true);
    expect(sameInbox("you@gmail.com", "other+you@gmail.com")).toBe(false);
    expect(forwardedForIncludes("you@gmail.com project@gmail.com", "you+provider@gmail.com")).toBe(true);
    expect(forwardedForIncludes("someone@gmail.com project@gmail.com", "you+provider@gmail.com")).toBe(false);
  });

  it("strips HTML (tags, styles, &#8377; entity) when there is no plain-text part", () => {
    const html = `<html><head><style>p{color:red}</style></head><body><p>&#8377;&nbsp;75.00 credited to a/c XX1111</p><td>UPI Ref: 400000000006</td></body></html>`;
    const r = parseBankAlert({ text: "", html });
    expect(r.parseStatus).toBe("PARSED");
    expect(r.amountPaise).toBe(7500);
    expect(r.utrCandidates).toEqual(["400000000006"]);
    expect(r.accountLast4).toBe("1111");
  });
});
