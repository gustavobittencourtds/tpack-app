"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { idleState } from "@/lib/action-state";
import { saveRoundAction } from "./actions";

export interface SelectableTeacher {
  id: string;
  name: string;
  email: string;
}

interface RoundFormProps {
  teachers: SelectableTeacher[];
  remainingDailyEmails: number;
  defaultClosesAt: string;
  round?: {
    id: string;
    title: string | null;
    closesAt: string;
    inviteMessage: string | null;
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
  round,
}: RoundFormProps) {
  const [state, action, isPending] = useActionState(saveRoundAction, idleState);
  const [selected, setSelected] = useState(() => new Set(round?.teacherIds ?? []));
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // O que foi digitado antes de a página ficar interativa não dispara onChange. Sem isto, o filtro
  // pareceria aplicado no campo, e "Selecionar todos" pegaria todos os professores.
  useEffect(() => {
    if (searchRef.current?.value) setSearch(searchRef.current.value);
  }, []);

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  const visibleIds = useMemo(() => {
    const term = search.trim().toLowerCase();
    return new Set(
      teachers
        .filter(
          (teacher) =>
            teacher.name.toLowerCase().includes(term) || teacher.email.toLowerCase().includes(term),
        )
        .map((teacher) => teacher.id),
    );
  }, [search, teachers]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function setVisible(isSelected: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of visibleIds) {
        if (isSelected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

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
      {round && <input type="hidden" name="roundId" value={round.id} />}

      <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-4 sm:p-6">
        <h2 className="text-2xl">Dados da rodada</h2>
        <div className="flex max-w-120 flex-col gap-5">
          <FormField
            label="Título (opcional)"
            name="title"
            maxLength={120}
            defaultValue={round?.title ?? ""}
            hint="O número da rodada é definido no envio."
            error={fieldErrors?.title}
          />
          <FormField
            label="Data de encerramento"
            name="closesAt"
            type="date"
            required
            defaultValue={round?.closesAt ?? defaultClosesAt}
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
              defaultValue={round?.inviteMessage ?? ""}
              aria-describedby="inviteMessage-descricao"
              className="border-line-strong bg-surface w-full rounded-xl border px-3.5 py-3 text-base"
            />
            <p id="inviteMessage-descricao" className="text-muted text-sm">
              Aparece no e-mail, junto com o modelo padrão do convite.
            </p>
          </div>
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
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0 flex-[1_1_260px]">
                  <Label htmlFor="busca">Filtrar por nome ou e-mail</Label>
                  <Input
                    id="busca"
                    type="search"
                    className="mt-1.5"
                    ref={searchRef}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setVisible(true)}>
                    Selecionar todos
                  </Button>
                  <Button variant="ghost" onClick={() => setVisible(false)}>
                    Limpar
                  </Button>
                </div>
              </div>
              <p className="font-semibold" role="status">
                {selected.size === 0
                  ? "Nenhum professor selecionado"
                  : selected.size === 1
                    ? "1 professor selecionado"
                    : `${selected.size} professores selecionados`}
              </p>
              {fieldErrors?.teacherIds && (
                <p className="text-danger text-sm">{fieldErrors.teacherIds}</p>
              )}
              <ul className="border-line max-h-120 overflow-y-auto rounded-xl border">
                {teachers.map((teacher) => (
                  <li key={teacher.id} hidden={!visibleIds.has(teacher.id)}>
                    <label className="border-line hover:bg-page flex min-h-11 cursor-pointer items-center gap-3 border-b px-4 py-2.5">
                      <input
                        type="checkbox"
                        name="teacherIds"
                        value={teacher.id}
                        checked={selected.has(teacher.id)}
                        onChange={() => toggle(teacher.id)}
                        className="accent-primary size-5 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium wrap-break-word">{teacher.name}</span>
                        <span className="text-muted block text-sm wrap-break-word">
                          {teacher.email}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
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
