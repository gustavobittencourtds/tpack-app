"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { authClient } from "./client";

const TOO_MANY_REQUESTS = 429;

export function ForgotPasswordForm() {
  const [status, setStatus] = useState<"idle" | "sent" | "limited" | "failed">("idle");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));

    startTransition(async () => {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: "/redefinir-senha",
      });
      if (!error) setStatus("sent");
      else setStatus(error.status === TOO_MANY_REQUESTS ? "limited" : "failed");
    });
  }

  if (status === "sent") {
    return (
      <Alert variant="success" role="status">
        <p>
          Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha. O link
          vale por 1 hora.
        </p>
        <p className="mt-2">
          Não chegou em alguns minutos? Procure no spam e confira se este é o e-mail do seu
          cadastro.
        </p>
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {status === "limited" && (
        <Alert variant="danger" role="alert">
          Muitas tentativas. Aguarde alguns minutos e tente de novo.
        </Alert>
      )}
      {status === "failed" && (
        <Alert variant="danger" role="alert">
          Não foi possível concluir agora. Tente novamente.
        </Alert>
      )}
      <FormField label="E-mail" name="email" type="email" autoComplete="email" required />
      <Button type="submit" size="lg" disabled={isPending}>
        {isPending ? "Enviando..." : "Enviar link"}
      </Button>
    </form>
  );
}
