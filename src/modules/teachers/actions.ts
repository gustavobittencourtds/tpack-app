"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validationErrorState, type ActionState } from "@/lib/action-state";
import { requireManager } from "@/lib/auth/guards";
import { AppError, errorSummary } from "@/lib/errors";
import { decodeCsv, MAX_CSV_BYTES, parseTeacherCsv, type ParsedCsv } from "./csv";
import { teacherIdSchema, teacherSchema } from "./schemas";
import {
  archiveTeacher,
  createTeacher,
  deleteTeacher,
  importTeachers,
  previewTeacherImport,
  restoreTeacher,
  updateTeacher,
  type ImportPreview,
} from "./service";

const GENERIC_ERROR = "Não foi possível concluir agora. Tente novamente.";

function toErrorState(error: unknown): ActionState {
  if (error instanceof AppError) {
    // O e-mail repetido aparece no próprio campo. O aviso do topo só aponta para ele.
    return error.code === "TEACHER_DUPLICATE"
      ? {
          status: "error",
          message: "Revise os campos destacados.",
          fieldErrors: { email: error.message },
        }
      : { status: "error", message: error.message };
  }
  console.error("Falha em uma operação de professores", errorSummary(error));
  return { status: "error", message: GENERIC_ERROR };
}

export async function createTeacherAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const parsed = teacherSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error);

  try {
    await createTeacher(manager.schoolId, manager.userId, parsed.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/professores");
  redirect("/professores?aviso=criado");
}

export async function updateTeacherAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const teacherId = teacherIdSchema.safeParse(formData.get("teacherId"));
  const parsed = teacherSchema.safeParse(Object.fromEntries(formData));
  if (!teacherId.success) return { status: "error", message: GENERIC_ERROR };
  if (!parsed.success) return validationErrorState(parsed.error);

  try {
    await updateTeacher(manager.schoolId, teacherId.data, parsed.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/professores");
  redirect("/professores?aviso=alterado");
}

async function runRowAction(
  formData: FormData,
  operation: typeof archiveTeacher,
  message: string,
): Promise<ActionState> {
  const manager = await requireManager();

  const teacherId = teacherIdSchema.safeParse(formData.get("teacherId"));
  if (!teacherId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    await operation(manager.schoolId, manager.userId, teacherId.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/professores");
  return { status: "success", message };
}

export async function archiveTeacherAction(_previous: ActionState, formData: FormData) {
  return runRowAction(formData, archiveTeacher, "Professor arquivado.");
}

export async function restoreTeacherAction(_previous: ActionState, formData: FormData) {
  return runRowAction(formData, restoreTeacher, "Professor restaurado.");
}

export async function deleteTeacherAction(_previous: ActionState, formData: FormData) {
  return runRowAction(formData, deleteTeacher, "Professor excluído definitivamente.");
}

async function readCsvFile(formData: FormData): Promise<ParsedCsv> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Escolha um arquivo CSV." };
  }
  if (file.size > MAX_CSV_BYTES) {
    return { ok: false, error: "O arquivo é grande demais. Envie até 512 KB." };
  }
  return parseTeacherCsv(decodeCsv(new Uint8Array(await file.arrayBuffer())));
}

export type PreviewState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "ready"; preview: ImportPreview };

export async function previewImportAction(
  _previous: PreviewState,
  formData: FormData,
): Promise<PreviewState> {
  const manager = await requireManager();

  const csv = await readCsvFile(formData);
  if (!csv.ok) return { status: "error", message: csv.error };

  try {
    return {
      status: "ready",
      preview: await previewTeacherImport(manager.schoolId, csv.rows),
    };
  } catch (error) {
    console.error("Falha ao gerar a prévia da importação", errorSummary(error));
    return { status: "error", message: GENERIC_ERROR };
  }
}

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; created: number; ignored: number };

/** Lê o arquivo de novo, porque o resultado da prévia veio do navegador e não é confiável. */
export async function confirmImportAction(
  _previous: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const manager = await requireManager();

  const csv = await readCsvFile(formData);
  if (!csv.ok) return { status: "error", message: csv.error };

  try {
    const result = await importTeachers(manager.schoolId, manager.userId, csv.rows);
    revalidatePath("/professores");
    return { status: "done", ...result };
  } catch (error) {
    console.error("Falha ao importar professores", errorSummary(error));
    return { status: "error", message: GENERIC_ERROR };
  }
}
