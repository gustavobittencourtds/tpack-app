"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idleState, type ActionState } from "@/lib/action-state";
import {
  approveSchoolAction,
  reactivateSchoolAction,
  rejectSchoolAction,
  retryEmailsAction,
  suspendSchoolAction,
} from "./actions";

const DECISIONS = {
  approve: {
    action: approveSchoolAction,
    label: "Aprovar",
    variant: "primary",
    confirmation: null,
  },
  reject: {
    action: rejectSchoolAction,
    label: "Recusar",
    variant: "outline",
    confirmation: { label: "Confirmar recusa", name: "Confirmar recusa de", warning: null },
  },
  suspend: {
    action: suspendSchoolAction,
    label: "Suspender",
    variant: "outline",
    confirmation: {
      label: "Confirmar suspensão",
      name: "Confirmar suspensão de",
      warning:
        "O gestor perde o acesso, e os links do questionário param de receber respostas. Nada é apagado.",
    },
  },
  reactivate: {
    action: reactivateSchoolAction,
    label: "Reativar",
    variant: "primary",
    confirmation: null,
  },
} as const;

type Decision = keyof typeof DECISIONS;

interface SchoolActionsProps {
  schoolId: string;
  schoolName: string;
  decisions: Decision[];
}

interface DecisionButtonProps {
  schoolId: string;
  schoolName: string;
  decision: Decision;
}

function DecisionButton({ schoolId, schoolName, decision }: DecisionButtonProps) {
  const { action, label, variant, confirmation } = DECISIONS[decision];
  const [state, submit, isPending] = useActionState<ActionState, FormData>(action, idleState);
  const [isConfirming, setIsConfirming] = useState(false);

  const isAsking = confirmation !== null && isConfirming;

  return (
    <form action={submit} className="flex max-w-90 flex-col items-start gap-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      {isAsking && confirmation.warning && (
        <p role="status" className="text-sm">
          {confirmation.warning}
        </p>
      )}
      {isAsking ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="destructive"
            disabled={isPending}
            aria-label={`${confirmation.name} ${schoolName}`}
          >
            {confirmation.label}
          </Button>
          <Button variant="ghost" onClick={() => setIsConfirming(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <Button
          type={confirmation ? "button" : "submit"}
          variant={variant}
          disabled={isPending}
          aria-label={`${label} ${schoolName}`}
          onClick={confirmation ? () => setIsConfirming(true) : undefined}
        >
          {label}
        </Button>
      )}
    </form>
  );
}

/** As decisões que cabem na situação atual da escola. */
export function SchoolActions({ schoolId, schoolName, decisions }: SchoolActionsProps) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      {decisions.map((decision) => (
        <DecisionButton
          key={decision}
          schoolId={schoolId}
          schoolName={schoolName}
          decision={decision}
        />
      ))}
    </div>
  );
}

export function RetryEmailsButton() {
  const [state, retry, isPending] = useActionState(retryEmailsAction, idleState);

  return (
    <form action={retry} className="flex flex-col items-start gap-2">
      {state.status === "success" && <p role="status">{state.message}</p>}
      <Button type="submit" variant="outline" disabled={isPending}>
        {isPending ? "Enviando..." : "Tentar enviar de novo"}
      </Button>
    </form>
  );
}
