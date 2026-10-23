import { Suspense } from "react";
import { PageSkeleton } from "@/components/coming-soon";
import { requirePageRole } from "@/server/auth/guards";

async function DevGate({ children }: { children: React.ReactNode }) {
  await requirePageRole("DEVELOPER");
  return children;
}

export default function DevLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DevGate>{children}</DevGate>
    </Suspense>
  );
}
