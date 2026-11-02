"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "./client";

type SignOutButtonProps = Pick<ComponentProps<typeof Button>, "className" | "variant">;

export function SignOutButton({ className, variant = "ghost" }: SignOutButtonProps) {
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
    <Button variant={variant} onClick={signOut} disabled={isPending} className={className}>
      <LogOut aria-hidden="true" />
      Sair
    </Button>
  );
}
