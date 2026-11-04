"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { idleState } from "@/lib/action-state";
import { updateProfileAction } from "./actions";

interface ProfileFormProps {
  name: string;
  email: string;
  /** Só gestores editam o nome da escola. */
  schoolName?: string;
}

export function ProfileForm({ name, email, schoolName }: ProfileFormProps) {
  const [state, action, isPending] = useActionState(updateProfileAction, idleState);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-100 flex-col gap-5">
      {state.status !== "idle" && (
        <Alert
          variant={state.status === "success" ? "success" : "danger"}
          role={state.status === "success" ? "status" : "alert"}
        >
          {state.message}
        </Alert>
      )}
      <FormField
        label="Seu nome"
        name="name"
        autoComplete="name"
        defaultValue={name}
        required
        error={fieldErrors?.name}
      />
      <FormField
        label="E-mail"
        name="email"
        type="email"
        defaultValue={email}
        readOnly
        className="bg-page text-muted"
        hint="É o e-mail usado para entrar. Ele não pode ser trocado aqui."
      />
      {schoolName !== undefined && (
        <FormField
          label="Nome da escola"
          name="schoolName"
          autoComplete="organization"
          defaultValue={schoolName}
          required
          hint="Aparece nos e-mails enviados aos professores."
          error={fieldErrors?.schoolName}
        />
      )}
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? "Salvando..." : "Salvar dados"}
      </Button>
    </form>
  );
}
