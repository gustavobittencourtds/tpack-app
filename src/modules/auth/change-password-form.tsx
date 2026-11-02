"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { authClient } from "./client";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, PASSWORD_HINT } from "./password-policy";

const TOO_MANY_REQUESTS = 429;

export function ChangePasswordForm() {
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const newPassword = String(form.get("newPassword"));

    if (newPassword !== form.get("confirmPassword")) {
      setFeedback({ ok: false, message: "As senhas novas não são iguais." });
      return;
    }

    startTransition(async () => {
      setFeedback(null);
      const { error } = await authClient.changePassword({
        currentPassword: String(form.get("currentPassword")),
        newPassword,
        revokeOtherSessions: true,
      });

      if (error) {
        setFeedback({
          ok: false,
          message:
            error.status === TOO_MANY_REQUESTS
              ? "Muitas tentativas. Aguarde um minuto e tente de novo."
              : "Não foi possível alterar. Confira a senha atual e se a nova tem pelo menos 10 caracteres.",
        });
        return;
      }

      formElement.reset();
      setFeedback({
        ok: true,
        message: "Senha alterada. As sessões em outros aparelhos foram encerradas.",
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-100 flex-col gap-5">
      {feedback && (
        <Alert variant={feedback.ok ? "success" : "danger"} role={feedback.ok ? "status" : "alert"}>
          {feedback.message}
        </Alert>
      )}
      <FormField
        label="Senha atual"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
      />
      <FormField
        label="Nova senha"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        hint={PASSWORD_HINT}
      />
      <FormField
        label="Confirme a nova senha"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? "Salvando..." : "Alterar senha"}
      </Button>
    </form>
  );
}
