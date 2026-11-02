"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { authClient } from "./client";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, PASSWORD_HINT } from "./password-policy";

export function ResetPasswordForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword"));

    if (newPassword !== form.get("confirmPassword")) {
      setError("As senhas não são iguais.");
      return;
    }

    startTransition(async () => {
      setError(null);
      const result = await authClient.resetPassword({ newPassword, token });
      if (result.error) {
        setError("Este link não é mais válido. Peça um novo link para redefinir a senha.");
        return;
      }
      setIsDone(true);
    });
  }

  if (isDone) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert variant="success" role="status">
          Senha alterada. Por segurança, as sessões abertas foram encerradas.
        </Alert>
        <Link href="/entrar" className="text-primary min-h-11 py-2.5 font-semibold underline">
          Entrar
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}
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
      <Button type="submit" size="lg" disabled={isPending}>
        {isPending ? "Salvando..." : "Salvar nova senha"}
      </Button>
    </form>
  );
}
