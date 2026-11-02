"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { cancelInvitationAction, resendInvitationAction } from "./actions";
import type { ResponseStatus } from "./status";

interface InvitationActionsProps {
  invitationId: string;
  teacherName: string;
  response: ResponseStatus;
}

export function InvitationActions({ invitationId, teacherName, response }: InvitationActionsProps) {
  const [resendState, resend, isResending] = useActionState(resendInvitationAction, idleState);
  const [cancelState, cancel, isCancelling] = useActionState(cancelInvitationAction, idleState);
  const [confirming, setConfirming] = useState<"resend" | "cancel" | null>(null);

  const isPending = isResending || isCancelling;
  const hasAnswered = response === "SUBMITTED" || response === "REOPENED";
  const error = [resendState, cancelState].find((state) => state.status === "error");
  const hiddenId = <input type="hidden" name="invitationId" value={invitationId} />;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {error?.status === "error" && (
        <Alert variant="danger" role="alert">
          {error.message}
        </Alert>
      )}
      {resendState.status === "success" && (
        <Alert variant="success" role="status">
          {resendState.message}
        </Alert>
      )}

      {confirming === "resend" ? (
        <form
          action={(formData) => {
            setConfirming(null);
            resend(formData);
          }}
          className="flex max-w-100 flex-col gap-3"
        >
          {hiddenId}
          <p className="text-sm">
            {teacherName} já respondeu. Um novo preenchimento será aberto, e a resposta anterior
            continua valendo até a nova ser enviada. Depois, ela fica só no histórico.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isPending}>
              Confirmar novo envio
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : confirming === "cancel" ? (
        <form
          action={(formData) => {
            setConfirming(null);
            cancel(formData);
          }}
          className="flex max-w-100 flex-col gap-3"
        >
          {hiddenId}
          <p className="text-sm">
            O link de {teacherName} deixa de valer, e o convite sai da taxa de resposta.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={isPending}>
              Confirmar cancelamento
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(null)}>
              Voltar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {response === "SUBMITTED" ? (
            <Button
              variant="outline"
              disabled={isPending}
              aria-label={`Reenviar para ${teacherName}`}
              onClick={() => setConfirming("resend")}
            >
              Reenviar
            </Button>
          ) : (
            <form action={resend}>
              {hiddenId}
              <Button
                type="submit"
                variant="outline"
                disabled={isPending}
                aria-label={`Reenviar para ${teacherName}`}
              >
                {isResending ? "Enviando..." : "Reenviar"}
              </Button>
            </form>
          )}
          {!hasAnswered && (
            <Button
              variant="ghost"
              disabled={isPending}
              aria-label={`Cancelar convite de ${teacherName}`}
              onClick={() => setConfirming("cancel")}
            >
              Cancelar convite
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
