import type { Metadata } from "next";
import { ParserTester } from "@/components/dev/parser-tester";

export const metadata: Metadata = { title: "Parser tester · Plugo dev", description: "Test how a bank alert email is parsed." };

export default function DevParserPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Parser tester</h1>
      <p className="mt-1.5 text-muted-foreground">If your bank&apos;s format isn&apos;t parsed, paste it here, adjust src/server/bank-alerts/parser.ts, and try again.</p>
      <ParserTester />
    </main>
  );
}
