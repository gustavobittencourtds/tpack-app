"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "./client";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      await authClient.signOut();
      router.replace("/entrar");
      router.refresh();
    });
  }

  return (
    <Button variant="ghost" onClick={signOut} disabled={isPending} className={className}>
      <LogOut aria-hidden="true" />
      Sair
    </Button>
  );
}
