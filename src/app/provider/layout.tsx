import { Suspense } from "react";
import { PageSkeleton } from "@/components/coming-soon";
import { ProviderNav } from "@/components/provider/provider-nav";
import { requirePageRole } from "@/server/auth/guards";

async function ProviderGate({ children }: { children: React.ReactNode }) {
  await requirePageRole("PROVIDER");
  return (
    <>
      <ProviderNav />
      {children}
    </>
  );
}

export default function ProviderLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProviderGate>{children}</ProviderGate>
    </Suspense>
  );
}
