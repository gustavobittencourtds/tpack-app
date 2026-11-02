"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { idleState } from "@/lib/action-state";
import { createTeacherAction, updateTeacherAction } from "./actions";
import { TEACHER_AREAS, TEACHING_STAGES } from "./options";

interface TeacherFormProps {
  teacher?: {
    id: string;
    name: string;
    email: string;
    area: string | null;
    stage: string | null;
  };
}

export function TeacherForm({ teacher }: TeacherFormProps) {
  const [state, action, isPending] = useActionState(
    teacher ? updateTeacherAction : createTeacherAction,
    idleState,
  );
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  // Enviar pelo evento mantém o que foi digitado quando o servidor devolve erros.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-120 flex-col gap-5">
      {state.status === "error" && (
        <Alert variant="danger" role="alert">
          {state.message}
        </Alert>
      )}
      {teacher && <input type="hidden" name="teacherId" value={teacher.id} />}
      <FormField
        label="Nome"
        name="name"
        autoComplete="off"
        required
        defaultValue={teacher?.name}
        error={fieldErrors?.name}
      />
      <FormField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="off"
        required
        defaultValue={teacher?.email}
        error={fieldErrors?.email}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="area">Área do conhecimento (opcional)</Label>
        <Select id="area" name="area" defaultValue={teacher?.area ?? ""}>
          <option value="">Não informada</option>
          {Object.entries(TEACHER_AREAS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="stage">Etapa de ensino (opcional)</Label>
        <Select id="stage" name="stage" defaultValue={teacher?.stage ?? ""}>
          <option value="">Não informada</option>
          {Object.entries(TEACHING_STAGES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Salvando..." : "Salvar"}
        </Button>
        <Link href="/professores" className={buttonVariants({ variant: "ghost" })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
