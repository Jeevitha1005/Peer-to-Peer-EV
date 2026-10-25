import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { publicUser } from "@/server/auth/guards";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your profile · Plugo", description: "Set up your Plugo profile." };

async function Onboarding() {
  const session = await getSession();
  if (!session) redirect("/login?next=/onboarding");
  return <OnboardingForm user={publicUser(session.user)} />;
}

export default function OnboardingPage() {
  return (
    <AuthShell>
      <Suspense fallback={<AuthFormSkeleton />}>
        <Onboarding />
      </Suspense>
    </AuthShell>
  );
}
