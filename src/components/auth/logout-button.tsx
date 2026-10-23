"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't log out. Try again.");
      setPending(false);
    }
  }

  return (
    <Button variant="outline" className={className ?? "h-10 px-4"} onClick={logout} disabled={pending}>
      <LogOut strokeWidth={1.75} />
      {pending ? "Logging out…" : "Log out"}
    </Button>
  );
}
