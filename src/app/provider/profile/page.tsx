import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth/auth-shell";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { publicUser, requirePageRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "Profile · Plugo", description: "Your name and the UPI ID drivers pay." };

async function Profile() {
  const user = await requirePageRole("PROVIDER");
  return <OnboardingForm user={publicUser(user)} mode="profile" />;
}

export default function ProviderProfilePage() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
      <div className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <Suspense fallback={<AuthFormSkeleton />}>
          <Profile />
        </Suspense>
      </div>
    </main>
  );
}
