"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { confirmEmailAction } from "./actions";

export function ConfirmEmailForm({ token }: { token: string }) {
  const [state, confirm, isPending] = useActionState(confirmEmailAction, idleState);

  if (state.status === "success") {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert variant="success" role="status">
          {state.message}
        </Alert>
        <Link href="/entrar" className="text-primary min-h-11 py-2.5 font-semibold underline">
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <form action={confirm} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      <p className="text-muted">
        Falta só este passo para o pedido de acesso da sua escola seguir para análise.
      </p>
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={isPending}>
        {isPending ? "Confirmando..." : "Confirmar e-mail"}
      </Button>
      {state.status === "error" && (
        <Link href="/entrar" className="text-primary font-semibold underline">
          Ir para o login
        </Link>
      )}
    </form>
  );
}
