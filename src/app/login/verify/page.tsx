import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { VerifyForm } from "@/components/auth/verify-form";

export const metadata: Metadata = { title: "Enter your code · Plugo", description: "Enter the 6-digit code we emailed you." };

export default function VerifyPage() {
  return (
    <AuthShell>
      <Suspense fallback={<AuthFormSkeleton />}>
        <VerifyForm />
      </Suspense>
    </AuthShell>
  );
}
