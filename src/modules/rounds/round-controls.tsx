"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { idleState } from "@/lib/action-state";
import {
  addTeachersAction,
  closeRoundAction,
  deleteDraftAction,
  extendRoundAction,
  remindPendingAction,
  setAutoRemindersAction,
} from "./actions";
import { AUTO_REMINDER_HINT } from "./labels";
import { TeacherPicker, type SelectableTeacher } from "./teacher-picker";

function Feedback({ state }: { state: Awaited<ReturnType<typeof closeRoundAction>> }) {
  if (state.status === "error") {
    return (
      <Alert variant="danger" role="alert">
        {state.fieldErrors?.[""] ?? state.message}
      </Alert>
    );
  }
  if (state.status === "success") {
    return (
      <Alert variant="success" role="status">
        {state.message}
      </Alert>
    );
  }
  return null;
}

interface RoundControlsProps {
  roundId: string;
  isOpen: boolean;
  closesAt: string;
  lastReminderLabel: string | null;
  availableTeachers: SelectableTeacher[];
  hasPending: boolean;
  autoReminders: boolean;
  /** Data do próximo lembrete automático, ou null se não houver outro até o encerramento. */
  nextAutoReminderLabel: string | null;
}

function AutoReminders({
  roundId,
  isEnabled,
  nextLabel,
}: {
  roundId: string;
  isEnabled: boolean;
  nextLabel: string | null;
}) {
  const [state, save, isPending] = useActionState(setAutoRemindersAction, idleState);

  return (
    <div className="border-line flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t pt-5">
      <div role="status" className="min-w-0 flex-[1_1_320px]">
        <h3 className="font-sans text-base font-semibold tracking-normal">
          Lembretes automáticos {isEnabled ? "ativados" : "desativados"}
        </h3>
        <p className="text-muted mt-1 text-sm">
          {!isEnabled
            ? AUTO_REMINDER_HINT
            : nextLabel
              ? `O próximo sai em ${nextLabel}, pela manhã, só para quem ainda não tiver respondido.`
              : "Não há outro previsto até o encerramento."}
        </p>
        <Feedback state={state} />
      </div>
      <form action={save}>
        <input type="hidden" name="roundId" value={roundId} />
        <input type="hidden" name="enabled" value={isEnabled ? "0" : "1"} />
        <Button
          type="submit"
          variant="outline"
          disabled={isPending}
          aria-label={`${isEnabled ? "Desativar" : "Ativar"} lembretes automáticos`}
        >
          {isEnabled ? "Desativar" : "Ativar"}
        </Button>
      </form>
    </div>
  );
}

function AddTeachers({ roundId, teachers }: { roundId: string; teachers: SelectableTeacher[] }) {
  const [state, add, isPending] = useActionState(addTeachersAction, idleState);
  const [selected, setSelected] = useState(() => new Set<string>());

  return (
    <form action={add} className="border-line flex flex-col gap-4 border-t pt-5">
      <input type="hidden" name="roundId" value={roundId} />
      <Feedback state={state} />
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="mb-3 font-semibold">Escolha quem entra nesta rodada</legend>
        <TeacherPicker teachers={teachers} selected={selected} onChange={setSelected} />
      </fieldset>
      <Button type="submit" disabled={isPending || selected.size === 0} className="self-start">
        {isPending ? "Preparando..." : "Adicionar e enviar convite"}
      </Button>
    </form>
  );
}

export function RoundControls({
  roundId,
  isOpen,
  closesAt,
  lastReminderLabel,
  availableTeachers,
  hasPending,
  autoReminders,
  nextAutoReminderLabel,
}: RoundControlsProps) {
  const [closeState, close, isClosing] = useActionState(closeRoundAction, idleState);
  const [extendState, extend, isExtending] = useActionState(extendRoundAction, idleState);
  const [remindState, remind, isReminding] = useActionState(remindPendingAction, idleState);
  const [isConfirmingClose, setIsConfirmingClose] = useState(false);
  const [isAddingOpen, setIsAddingOpen] = useState(false);

  const hiddenId = <input type="hidden" name="roundId" value={roundId} />;

  return (
    <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-4 sm:p-6">
      <h2 className="text-2xl">Gerenciar rodada</h2>

      {/* Cada aviso de sucesso só vale enquanto a rodada continua na situação que ele descreve. */}
      {(closeState.status !== "success" || !isOpen) && <Feedback state={closeState} />}
      {(extendState.status !== "success" || isOpen) && <Feedback state={extendState} />}
      <Feedback state={remindState} />

      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <form action={extend} className="flex flex-wrap items-end gap-2">
          {hiddenId}
          <FormField
            label={isOpen ? "Prorrogar até" : "Reabrir até"}
            name="closesAt"
            type="date"
            required
            defaultValue={closesAt}
          />
          <Button type="submit" variant="outline" disabled={isExtending} className="min-h-12">
            {isOpen ? "Prorrogar" : "Reabrir"}
          </Button>
        </form>

        {isOpen && (
          <>
            <form action={remind} className="flex flex-col items-start gap-1.5">
              {hiddenId}
              <Button type="submit" disabled={isReminding || !hasPending} className="min-h-12">
                {isReminding ? "Preparando..." : "Lembrar pendentes"}
              </Button>
              {lastReminderLabel && (
                <p className="text-muted text-sm">Último lembrete: {lastReminderLabel}</p>
              )}
            </form>

            {availableTeachers.length > 0 && (
              <Button
                variant="outline"
                className="min-h-12"
                aria-expanded={isAddingOpen}
                onClick={() => setIsAddingOpen((value) => !value)}
              >
                Adicionar professores
              </Button>
            )}

            {isConfirmingClose ? (
              <form action={close} className="flex flex-wrap items-center gap-2">
                {hiddenId}
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isClosing}
                  className="min-h-12"
                >
                  Confirmar encerramento
                </Button>
                <Button variant="ghost" onClick={() => setIsConfirmingClose(false)}>
                  Cancelar
                </Button>
              </form>
            ) : (
              <Button
                variant="ghost"
                className="min-h-12"
                onClick={() => setIsConfirmingClose(true)}
              >
                Encerrar rodada
              </Button>
            )}
          </>
        )}
      </div>

      {isOpen && isAddingOpen && (
        // Depois de adicionar, a lista muda, e a escolha anterior não vale mais.
        <AddTeachers
          key={availableTeachers.length}
          roundId={roundId}
          teachers={availableTeachers}
        />
      )}

      {isOpen && (
        <AutoReminders
          roundId={roundId}
          isEnabled={autoReminders}
          nextLabel={nextAutoReminderLabel}
        />
      )}
    </section>
  );
}

export function DeleteDraftButton({ roundId }: { roundId: string }) {
  const [state, remove, isPending] = useActionState(deleteDraftAction, idleState);
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <div className="flex flex-col items-start gap-2">
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      {isConfirming ? (
        <form action={remove} className="flex flex-wrap gap-2">
          <input type="hidden" name="roundId" value={roundId} />
          <Button type="submit" variant="destructive" disabled={isPending}>
            Confirmar exclusão do rascunho
          </Button>
          <Button variant="ghost" onClick={() => setIsConfirming(false)}>
            Cancelar
          </Button>
        </form>
      ) : (
        <Button variant="ghost" onClick={() => setIsConfirming(true)}>
          Excluir rascunho
        </Button>
      )}
    </div>
  );
}
