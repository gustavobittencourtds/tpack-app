"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { idleState, type ActionState } from "@/lib/action-state";
import {
  cancelManagerInviteAction,
  inviteManagerAction,
  removeManagerAction,
  resendManagerInviteAction,
} from "./actions";

function Feedback({ state }: { state: ActionState }) {
  if (state.status === "idle") return null;
  const isError = state.status === "error";
  return (
    <Alert variant={isError ? "danger" : "success"} role={isError ? "alert" : "status"}>
      {state.message}
    </Alert>
  );
}

export function InviteManagerForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, invite, isPending] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const next = await inviteManagerAction(previous, formData);
      if (next.status === "success") formRef.current?.reset();
      return next;
    },
    idleState,
  );
  const fieldError = state.status === "error" ? state.fieldErrors?.inviteEmail : undefined;

  // Enviar pelo evento mantém o que foi digitado quando o servidor devolve erros.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => invite(formData));
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="border-line flex flex-col gap-4 border-t pt-5"
    >
      <h3 className="font-sans text-base font-semibold tracking-normal">Convidar outra pessoa</h3>
      {!fieldError && <Feedback state={state} />}
      <div className="flex max-w-140 flex-col gap-4">
        <FormField
          label="E-mail de quem vai receber o convite"
          name="inviteEmail"
          type="email"
          autoComplete="off"
          required
          hint="Cada e-mail só pode estar em uma escola."
          error={fieldError}
        />
        <Button type="submit" disabled={isPending} className="self-start">
          {isPending ? "Enviando..." : "Enviar convite"}
        </Button>
      </div>
    </form>
  );
}

export function InviteActions({ inviteId, email }: { inviteId: string; email: string }) {
  const [resendState, resend, isResending] = useActionState(resendManagerInviteAction, idleState);
  const [cancelState, cancel, isCancelling] = useActionState(cancelManagerInviteAction, idleState);

  return (
    <div className="flex max-w-90 flex-col items-start gap-2">
      <Feedback state={resendState} />
      {cancelState.status === "error" && <Feedback state={cancelState} />}
      <form className="flex flex-wrap gap-2">
        <input type="hidden" name="inviteId" value={inviteId} />
        <Button
          type="submit"
          variant="outline"
          formAction={resend}
          disabled={isResending || isCancelling}
          aria-label={`Reenviar convite para ${email}`}
        >
          {isResending ? "Enviando..." : "Reenviar"}
        </Button>
        <Button
          type="submit"
          variant="ghost"
          formAction={cancel}
          disabled={isResending || isCancelling}
          aria-label={`Cancelar convite para ${email}`}
        >
          Cancelar convite
        </Button>
      </form>
    </div>
  );
}

export function RemoveManagerButton({ userId, name }: { userId: string; name: string }) {
  const [state, remove, isPending] = useActionState(removeManagerAction, idleState);
  const [isConfirming, setIsConfirming] = useState(false);

  if (!isConfirming) {
    return (
      <Button variant="ghost" aria-label={`Remover ${name}`} onClick={() => setIsConfirming(true)}>
        Remover
      </Button>
    );
  }

  return (
    <form action={remove} className="flex max-w-90 flex-col items-start gap-2">
      <input type="hidden" name="userId" value={userId} />
      {state.status === "error" && <Feedback state={state} />}
      <p role="status" className="text-sm">
        {name} perde o acesso na hora. Os professores, as rodadas e as respostas continuam na
        escola.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="destructive"
          disabled={isPending}
          aria-label={`Confirmar remoção de ${name}`}
        >
          Confirmar remoção
        </Button>
        <Button variant="ghost" onClick={() => setIsConfirming(false)}>
          Voltar
        </Button>
      </div>
    </form>
  );
}
