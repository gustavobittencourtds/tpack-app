"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { validationErrorState, type ActionState } from "@/lib/action-state";
import { requireManager, type ManagerContext } from "@/lib/auth/guards";
import { AppError, errorSummary } from "@/lib/errors";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { idSchema, inviteEmailSchema, newManagerSchema } from "./schemas";
import {
  acceptManagerInvite,
  cancelManagerInvite,
  inviteManager,
  removeManager,
  resendManagerInvite,
} from "./service";

const GENERIC_ERROR = "Não foi possível concluir agora. Tente novamente.";
const NOT_DELIVERED =
  "O convite foi criado, mas o e-mail não saiu. Confira o endereço e use “Reenviar”.";
const ACCEPT_RULE = { max: 20, windowSeconds: 15 * 60 };
const MAX_TOKEN_LENGTH = 200;

function toErrorState(error: unknown): ActionState {
  if (error instanceof AppError) return { status: "error", message: error.message };
  console.error("Falha em uma operação da gestão", errorSummary(error));
  return { status: "error", message: GENERIC_ERROR };
}

export async function inviteManagerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const manager = await requireManager();

  const parsed = inviteEmailSchema.safeParse({ inviteEmail: formData.get("inviteEmail") ?? "" });
  if (!parsed.success) return validationErrorState(parsed.error);

  try {
    const email = parsed.data.inviteEmail;
    const { delivered } = await inviteManager(manager.schoolId, manager.userId, email);
    revalidatePath("/conta");
    return delivered
      ? { status: "success", message: `Convite enviado para ${email}. Ele vale por 7 dias.` }
      : { status: "error", message: NOT_DELIVERED };
  } catch (error) {
    return toErrorState(error);
  }
}

/** Lê o id do campo indicado e aplica a mudança na escola de quem está logado. */
async function changeManagers(
  formData: FormData,
  field: "inviteId" | "userId",
  change: (manager: ManagerContext, id: string) => Promise<ActionState>,
): Promise<ActionState> {
  const manager = await requireManager();

  const id = idSchema.safeParse(formData.get(field));
  if (!id.success) return { status: "error", message: GENERIC_ERROR };

  try {
    const state = await change(manager, id.data);
    revalidatePath("/conta");
    return state;
  } catch (error) {
    return toErrorState(error);
  }
}

export async function resendManagerInviteAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return changeManagers(formData, "inviteId", async ({ schoolId, userId }, inviteId) => {
    const { delivered } = await resendManagerInvite(schoolId, userId, inviteId);
    return delivered
      ? { status: "success", message: "Novo link enviado. O link anterior deixou de valer." }
      : { status: "error", message: NOT_DELIVERED };
  });
}

export async function cancelManagerInviteAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return changeManagers(formData, "inviteId", async ({ schoolId, userId }, inviteId) => {
    await cancelManagerInvite(schoolId, userId, inviteId);
    return { status: "success", message: "Convite cancelado." };
  });
}

export async function removeManagerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return changeManagers(formData, "userId", async ({ schoolId, userId }, removedUserId) => {
    await removeManager(schoolId, userId, removedUserId);
    return { status: "success", message: "Pessoa removida da gestão." };
  });
}

/** Pública: o acesso vem só do link assinado, enviado por e-mail. */
export async function acceptManagerInviteAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = formData.get("token");
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    return { status: "error", message: GENERIC_ERROR };
  }

  const ip = getClientIp(await headers());
  if (!(await consumeRateLimit(`manager-accept:${ip}`, ACCEPT_RULE))) {
    return { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." };
  }

  // Quem já tem conta só confirma, sem preencher nada.
  let account = null;
  if (formData.has("password")) {
    const parsed = newManagerSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return validationErrorState(parsed.error);
    account = { name: parsed.data.name, password: parsed.data.password };
  }

  try {
    await acceptManagerInvite(token, account);
  } catch (error) {
    return toErrorState(error);
  }
  return {
    status: "success",
    message: account
      ? "Conta criada. Entre com o seu e-mail e a senha que você acabou de definir."
      : "Convite aceito. Entre com o seu e-mail e a senha que você já usa.",
  };
}
