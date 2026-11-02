"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { approveSchoolAction, rejectSchoolAction, retryEmailsAction } from "./actions";

interface ReviewActionsProps {
  schoolId: string;
  schoolName: string;
  canReject?: boolean;
}

export function ReviewActions({ schoolId, schoolName, canReject = true }: ReviewActionsProps) {
  const [approval, approve, isApproving] = useActionState(approveSchoolAction, idleState);
  const [rejection, reject, isRejecting] = useActionState(rejectSchoolAction, idleState);
  const [isConfirmingRejection, setIsConfirmingRejection] = useState(false);

  const isPending = isApproving || isRejecting;
  const error = [approval, rejection].find((state) => state.status === "error");

  return (
    <div className="flex flex-col gap-3">
      {error?.status === "error" && (
        <Alert variant="danger" role="alert">
          {error.message}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <form action={approve}>
          <input type="hidden" name="schoolId" value={schoolId} />
          <Button type="submit" disabled={isPending} aria-label={`Aprovar ${schoolName}`}>
            Aprovar
          </Button>
        </form>
        {canReject &&
          (isConfirmingRejection ? (
            <form action={reject} className="flex flex-wrap gap-2">
              <input type="hidden" name="schoolId" value={schoolId} />
              <Button
                type="submit"
                variant="destructive"
                disabled={isPending}
                aria-label={`Confirmar recusa de ${schoolName}`}
              >
                Confirmar recusa
              </Button>
              <Button variant="ghost" onClick={() => setIsConfirmingRejection(false)}>
                Cancelar
              </Button>
            </form>
          ) : (
            <Button
              variant="outline"
              disabled={isPending}
              aria-label={`Recusar ${schoolName}`}
              onClick={() => setIsConfirmingRejection(true)}
            >
              Recusar
            </Button>
          ))}
      </div>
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
