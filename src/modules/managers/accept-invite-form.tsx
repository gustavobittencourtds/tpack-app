"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { idleState } from "@/lib/action-state";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_HINT,
} from "@/modules/auth/password-policy";
import { acceptManagerInviteAction } from "./actions";

interface AcceptInviteFormProps {
  token: string;
  email: string;
  needsAccount: boolean;
}

export function AcceptInviteForm({ token, email, needsAccount }: AcceptInviteFormProps) {
  const [state, accept, isPending] = useActionState(acceptManagerInviteAction, idleState);

  // Enviar pelo evento mantém o que foi digitado quando o servidor devolve erros.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => accept(formData));
  }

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

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      <FormField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={email}
        readOnly
        className="bg-page text-muted"
        hint="É com ele que você vai entrar."
      />
      {needsAccount && (
        <>
          <FormField
            label="Seu nome"
            name="name"
            autoComplete="name"
            required
            error={fieldErrors?.name}
          />
          <FormField
            label="Senha"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            hint={PASSWORD_HINT}
            error={fieldErrors?.password}
          />
          <FormField
            label="Confirme a senha"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            error={fieldErrors?.confirmPassword}
          />
        </>
      )}
      <Button type="submit" size="lg" disabled={isPending} className="mt-1">
        {isPending ? "Aceitando..." : needsAccount ? "Criar conta e aceitar" : "Aceitar convite"}
      </Button>
    </form>
  );
}
