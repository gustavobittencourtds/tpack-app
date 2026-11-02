"use client";

import type { Route } from "next";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { archiveTeacherAction, deleteTeacherAction, restoreTeacherAction } from "./actions";

interface TeacherRowActionsProps {
  teacherId: string;
  teacherName: string;
  isArchived: boolean;
}

export function TeacherRowActions({ teacherId, teacherName, isArchived }: TeacherRowActionsProps) {
  const [archiveState, archive, isArchiving] = useActionState(archiveTeacherAction, idleState);
  const [restoreState, restore, isRestoring] = useActionState(restoreTeacherAction, idleState);
  const [deleteState, remove, isDeleting] = useActionState(deleteTeacherAction, idleState);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const isPending = isArchiving || isRestoring || isDeleting;
  const error = [archiveState, restoreState, deleteState].find((state) => state.status === "error");
  const hiddenId = <input type="hidden" name="teacherId" value={teacherId} />;

  return (
    <div className="flex flex-col gap-2">
      {error?.status === "error" && (
        <Alert variant="danger" role="alert">
          {error.message}
        </Alert>
      )}
      {isArchived ? (
        isConfirmingDelete ? (
          <form action={remove} className="flex max-w-100 flex-col gap-3">
            {hiddenId}
            <p className="text-sm">
              Isso apaga o nome, o e-mail, a área e a etapa de {teacherName} e não pode ser
              desfeito.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" disabled={isPending}>
                Confirmar exclusão
              </Button>
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <form action={restore}>
              {hiddenId}
              <Button
                type="submit"
                variant="outline"
                disabled={isPending}
                aria-label={`Restaurar ${teacherName}`}
              >
                Restaurar
              </Button>
            </form>
            <Button
              variant="ghost"
              disabled={isPending}
              aria-label={`Excluir definitivamente ${teacherName}`}
              onClick={() => setIsConfirmingDelete(true)}
            >
              Excluir definitivamente
            </Button>
          </div>
        )
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/professores/${teacherId}/editar` as Route}
            aria-label={`Editar ${teacherName}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Editar
          </Link>
          <form action={archive}>
            {hiddenId}
            <Button
              type="submit"
              variant="ghost"
              disabled={isPending}
              aria-label={`Arquivar ${teacherName}`}
            >
              Arquivar
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
