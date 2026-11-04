"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { idleState } from "@/lib/action-state";
import { createAdminSchoolAction } from "./actions";

export function AdminSchoolForm() {
  const [state, action, isPending] = useActionState(createAdminSchoolAction, idleState);

  // Enviar pelo evento mantém o que foi digitado quando o servidor devolve erros.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-100 flex-col gap-5">
      {state.status === "error" && !fieldErrors && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      <FormField
        label="Nome da escola"
        name="schoolName"
        autoComplete="organization"
        required
        error={fieldErrors?.schoolName}
      />
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? "Criando..." : "Criar minha escola"}
      </Button>
    </form>
  );
}
