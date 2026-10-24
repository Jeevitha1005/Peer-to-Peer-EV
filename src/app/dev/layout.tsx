import { Suspense } from "react";
import { PageSkeleton } from "@/components/coming-soon";
import { DevNav } from "@/components/dev/dev-nav";
import { requirePageRole } from "@/server/auth/guards";

async function DevGate({ children }: { children: React.ReactNode }) {
  await requirePageRole("DEVELOPER");
  return (
    <>
      <DevNav />
      {children}
    </>
  );
}

export default function DevLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DevGate>{children}</DevGate>
    </Suspense>
  );
}
