"use server";

import { isAPIError } from "better-auth/api";
import type { ActionState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import { errorSummary } from "@/lib/errors";

const MAX_TOKEN_LENGTH = 2_000;
const INVALID_LINK =
  "Este link não é válido ou já expirou. Entre com o e-mail e a senha para receber outro.";

/** Pública: o acesso vem só do link assinado, enviado por e-mail. */
export async function confirmEmailAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = formData.get("token");
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    return { status: "error", message: INVALID_LINK };
  }

  try {
    await auth.api.verifyEmail({ query: { token } });
  } catch (error) {
    if (isAPIError(error)) return { status: "error", message: INVALID_LINK };
    console.error("Falha ao confirmar um e-mail", errorSummary(error));
    return { status: "error", message: "Não foi possível confirmar agora. Tente novamente." };
  }

  return {
    status: "success",
    message: "E-mail confirmado. Quando o seu acesso for liberado, você receberá uma mensagem.",
  };
}
