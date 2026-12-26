"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { idleState } from "@/lib/action-state";
import { saveRoundAction } from "./actions";
import { AUTO_REMINDER_HINT } from "./labels";
import { TeacherPicker, type SelectableTeacher } from "./teacher-picker";

interface RoundFormProps {
  teachers: SelectableTeacher[];
  remainingDailyEmails: number;
  defaultClosesAt: string;
  /** Com id, edita o rascunho. Sem id, só preenche uma rodada nova, como ao repetir outra. */
  initial?: {
    id?: string;
    title?: string | null;
    closesAt?: string;
    inviteMessage: string | null;
    autoReminders: boolean;
    teacherIds: string[];
  };
}

function plural(count: number) {
  return count === 1 ? "1 professor" : `${count} professores`;
}

export function RoundForm({
  teachers,
  remainingDailyEmails,
  defaultClosesAt,
  initial,
}: RoundFormProps) {
  const [state, action, isPending] = useActionState(saveRoundAction, idleState);
  const [selected, setSelected] = useState(() => new Set(initial?.teacherIds));

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  // Enviar pelo evento mantém o que foi digitado quando o servidor devolve erros.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => action(formData));
  }

  const exceedsQuota = selected.size > remainingDailyEmails;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      {initial?.id && <input type="hidden" name="roundId" value={initial.id} />}

      <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-4 sm:p-6">
        <h2 className="text-2xl">Dados da rodada</h2>
        <div className="flex max-w-120 flex-col gap-5">
          <FormField
            label="Título (opcional)"
            name="title"
            maxLength={120}
            defaultValue={initial?.title ?? ""}
            hint="O número da rodada é definido no envio."
            error={fieldErrors?.title}
          />
          <FormField
            label="Data de encerramento"
            name="closesAt"
            type="date"
            required
            defaultValue={initial?.closesAt ?? defaultClosesAt}
            hint="O link vale até o fim deste dia, e o prazo pode ser prorrogado."
            error={fieldErrors?.closesAt}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inviteMessage">Mensagem da escola (opcional)</Label>
            <textarea
              id="inviteMessage"
              name="inviteMessage"
              rows={3}
              maxLength={1000}
              defaultValue={initial?.inviteMessage ?? ""}
              aria-describedby="inviteMessage-descricao"
              className="border-line-strong bg-surface w-full rounded-xl border px-3.5 py-3 text-base"
            />
            <p id="inviteMessage-descricao" className="text-muted text-sm">
              Aparece no e-mail, junto com o modelo padrão do convite.
            </p>
          </div>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="autoReminders"
              defaultChecked={initial?.autoReminders ?? true}
              aria-describedby="autoReminders-descricao"
              className="accent-primary mt-0.5 size-5 shrink-0"
            />
            <span>
              <span className="block font-medium">Enviar lembretes automáticos</span>
              <span id="autoReminders-descricao" className="text-muted mt-0.5 block text-sm">
                {AUTO_REMINDER_HINT}
              </span>
            </span>
          </label>
        </div>
      </section>

      <fieldset className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <legend className="font-display float-left w-full text-2xl font-bold tracking-tight">
          Professores
        </legend>
        <div className="clear-both flex flex-col gap-4 pt-4">
          {teachers.length === 0 ? (
            <p className="text-muted">
              Cadastre professores antes de enviar.{" "}
              <Link href="/professores" className="text-primary font-semibold underline">
                Ir para professores
              </Link>
            </p>
          ) : (
            <TeacherPicker
              teachers={teachers}
              selected={selected}
              onChange={setSelected}
              error={fieldErrors?.teacherIds}
            />
          )}
        </div>
      </fieldset>

      {exceedsQuota && (
        <Alert variant="warning" role="status">
          A conta de e-mail ainda envia cerca de {remainingDailyEmails} mensagens hoje. Os convites
          que passarem disso podem falhar e precisarão ser reenviados amanhã.
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="lg"
          name="intent"
          value="send"
          disabled={isPending || selected.size === 0}
        >
          {isPending
            ? "Salvando..."
            : selected.size === 0
              ? "Enviar"
              : `Enviar para ${plural(selected.size)}`}
        </Button>
        <Button
          type="submit"
          size="lg"
          variant="outline"
          name="intent"
          value="draft"
          disabled={isPending}
        >
          Salvar rascunho
        </Button>
        <Link href="/rodadas" className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
