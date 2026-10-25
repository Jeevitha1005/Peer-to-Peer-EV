import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DevTablePage } from "@/components/dev/dev-table";
import { DEV_TABLES, type DevTable } from "@/server/dev/console";

export const metadata: Metadata = { title: "Tables · Plugo dev", description: "Latest rows of a table (developer console)." };

type Params = { params: Promise<{ table: string }> };

async function Table({ params }: Params) {
  const { table } = await params;
  if (!(DEV_TABLES as readonly string[]).includes(table)) notFound();
  return <DevTablePage table={table as DevTable} />;
}

export default function DevTableRoute({ params }: Params) {
  return (
    <Suspense fallback={<div className="mx-auto mt-10 h-64 w-full max-w-6xl animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
      <Table params={params} />
    </Suspense>
  );
}
