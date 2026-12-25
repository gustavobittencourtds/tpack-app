"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { idleState, validationErrorState, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { AppError, errorSummary } from "@/lib/errors";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { retryFailedPlatformEmails } from "@/modules/email/service";
import { registerSchoolSchema, schoolIdSchema, schoolNameSchema } from "./schemas";
import {
  approveSchool,
  createAdminSchool,
  reactivateSchool,
  registerSchool,
  rejectSchool,
  suspendSchool,
} from "./service";

const REGISTER_RULE = { max: 5, windowSeconds: 60 * 60 };
const GENERIC_ERROR = "Não foi possível concluir agora. Tente novamente.";

export async function registerSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = registerSchoolSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error);

  const ip = getClientIp(await headers());
  if (!(await consumeRateLimit(`register:${ip}`, REGISTER_RULE))) {
    return { status: "error", message: "Muitas solicitações. Tente novamente mais tarde." };
  }

  try {
    await registerSchool(parsed.data);
  } catch (error) {
    console.error("Falha ao registrar uma escola", errorSummary(error));
    return { status: "error", message: GENERIC_ERROR };
  }

  return {
    status: "success",
    // Vale para e-mail novo e já cadastrado, sem dizer qual é o caso.
    message:
      "Solicitação recebida. Agora confira o seu e-mail, inclusive o spam, e siga a mensagem que enviamos.",
  };
}

async function reviewAction(formData: FormData, review: typeof approveSchool, message: string) {
  const admin = await requirePlatformAdmin();

  const schoolId = schoolIdSchema.safeParse(formData.get("schoolId"));
  if (!schoolId.success) return { status: "error", message: GENERIC_ERROR } as const;

  try {
    await review(schoolId.data, admin.userId);
  } catch (error) {
    if (error instanceof AppError) return { status: "error", message: error.message } as const;
    console.error("Falha ao analisar uma solicitação", errorSummary(error));
    return { status: "error", message: GENERIC_ERROR } as const;
  }

  revalidatePath("/admin");
  return { status: "success", message } as const;
}

export async function approveSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return reviewAction(
    formData,
    approveSchool,
    "Escola aprovada. O gestor será avisado por e-mail.",
  );
}

export async function rejectSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return reviewAction(formData, rejectSchool, "Solicitação recusada. O gestor será avisado.");
}

export async function suspendSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return reviewAction(formData, suspendSchool, "Escola suspensa. O gestor será avisado.");
}

export async function reactivateSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return reviewAction(formData, reactivateSchool, "Escola reativada. O gestor será avisado.");
}

export async function createAdminSchoolAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requirePlatformAdmin();

  const schoolName = schoolNameSchema.safeParse(formData.get("schoolName"));
  if (!schoolName.success) {
    const message = schoolName.error.issues[0]?.message ?? GENERIC_ERROR;
    return { status: "error", message, fieldErrors: { schoolName: message } };
  }

  try {
    await createAdminSchool(admin.userId, schoolName.data);
  } catch (error) {
    if (error instanceof AppError) return { status: "error", message: error.message };
    console.error("Falha ao criar a escola do administrador", errorSummary(error));
    return { status: "error", message: GENERIC_ERROR };
  }

  revalidatePath("/", "layout");
  redirect("/painel");
}

export async function retryEmailsAction(): Promise<ActionState> {
  await requirePlatformAdmin();

  const attempted = await retryFailedPlatformEmails();
  revalidatePath("/admin");
  return attempted > 0
    ? { status: "success", message: "Novo envio concluído. Confira se ainda há falhas." }
    : idleState;
}
