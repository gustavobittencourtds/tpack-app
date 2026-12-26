"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { idleState, validationErrorState, type ActionState } from "@/lib/action-state";
import { requireManager } from "@/lib/auth/guards";
import { AppError, errorSummary } from "@/lib/errors";
import { deadlineSchema, idListSchema, idSchema, roundSchema } from "./schemas";
import {
  addTeachersToRound,
  cancelInvitation,
  closeRound,
  deleteDraftRound,
  extendRound,
  openRound,
  processRoundEmails,
  remindPendingTeachers,
  resendInvitation,
  saveDraftRound,
  setAutoReminders,
} from "./service";

const GENERIC_ERROR = "Não foi possível concluir agora. Tente novamente.";

function toErrorState(error: unknown): ActionState {
  if (error instanceof AppError) return { status: "error", message: error.message };
  console.error("Falha em uma operação de rodadas", errorSummary(error));
  return { status: "error", message: GENERIC_ERROR };
}

export async function saveRoundAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const parsed = roundSchema.safeParse({
    title: formData.get("title") ?? "",
    closesAt: formData.get("closesAt") ?? "",
    inviteMessage: formData.get("inviteMessage") ?? "",
    teacherIds: formData.getAll("teacherIds"),
    autoReminders: formData.get("autoReminders") === "on",
  });
  if (!parsed.success) return validationErrorState(parsed.error);

  const isSending = formData.get("intent") === "send";
  if (isSending && parsed.data.teacherIds.length === 0) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { teacherIds: "Escolha pelo menos um professor." },
    };
  }

  const roundId = formData.get("roundId");
  let savedId: string;
  try {
    savedId = await saveDraftRound(
      manager.schoolId,
      manager.userId,
      parsed.data,
      typeof roundId === "string" && roundId ? roundId : undefined,
    );
    if (isSending) await openRound(manager.schoolId, manager.userId, savedId);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/rodadas");
  redirect(isSending ? `/rodadas/${savedId}?aba=professores&enviar=1` : "/rodadas?aviso=rascunho");
}

export async function deleteDraftAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    await deleteDraftRound(manager.schoolId, roundId.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/rodadas");
  redirect("/rodadas?aviso=rascunho-excluido");
}

export type EmailProgress = { processed: number; remaining: number; failed: number } | null;

/** Envia um lote. A tela chama de novo até acabar, mostrando o progresso. */
export async function processEmailsAction(roundId: string): Promise<EmailProgress> {
  const manager = await requireManager();

  const id = idSchema.safeParse(roundId);
  if (!id.success) return null;

  try {
    return await processRoundEmails(manager.schoolId, id.data);
  } catch (error) {
    console.error("Falha ao processar os e-mails de uma rodada", errorSummary(error));
    return null;
  }
}

export async function closeRoundAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    await closeRound(manager.schoolId, manager.userId, roundId.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath(`/rodadas/${roundId.data}`);
  return { status: "success", message: "Rodada encerrada." };
}

export async function extendRoundAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  const closesAt = deadlineSchema.safeParse(formData.get("closesAt") ?? "");
  if (!closesAt.success) return validationErrorState(closesAt.error);

  try {
    await extendRound(manager.schoolId, manager.userId, roundId.data, closesAt.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath(`/rodadas/${roundId.data}`);
  return { status: "success", message: "Prazo alterado. A rodada está aberta." };
}

export async function remindPendingAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    await remindPendingTeachers(manager.schoolId, manager.userId, roundId.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath(`/rodadas/${roundId.data}`);
  redirect(`/rodadas/${roundId.data}?aba=professores&enviar=1`);
}

export async function setAutoRemindersAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    const isEnabled = formData.get("enabled") === "1";
    await setAutoReminders(manager.schoolId, manager.userId, roundId.data, isEnabled);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath(`/rodadas/${roundId.data}`);
  // A própria tela mostra a nova situação, então não há aviso de sucesso.
  return idleState;
}

export async function addTeachersAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const roundId = idSchema.safeParse(formData.get("roundId"));
  if (!roundId.success) return { status: "error", message: GENERIC_ERROR };

  const teacherIds = idListSchema.safeParse(formData.getAll("teacherIds"));
  if (!teacherIds.success) {
    return { status: "error", message: "Escolha pelo menos um professor." };
  }

  try {
    await addTeachersToRound(manager.schoolId, manager.userId, roundId.data, teacherIds.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath(`/rodadas/${roundId.data}`);
  redirect(`/rodadas/${roundId.data}?aba=professores&enviar=1`);
}

export async function cancelInvitationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const invitationId = idSchema.safeParse(formData.get("invitationId"));
  if (!invitationId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    await cancelInvitation(manager.schoolId, manager.userId, invitationId.data);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath("/rodadas", "layout");
  return { status: "success", message: "Convite cancelado." };
}

export async function resendInvitationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const invitationId = idSchema.safeParse(formData.get("invitationId"));
  if (!invitationId.success) return { status: "error", message: GENERIC_ERROR };

  try {
    const { delivered } = await resendInvitation(
      manager.schoolId,
      manager.userId,
      invitationId.data,
    );
    revalidatePath("/rodadas", "layout");
    return delivered
      ? { status: "success", message: "Novo link enviado. O link anterior deixou de valer." }
      : { status: "error", message: "Não foi possível enviar o e-mail. Tente novamente." };
  } catch (error) {
    return toErrorState(error);
  }
}
