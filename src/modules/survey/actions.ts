"use server";

import { headers } from "next/headers";
import { errorSummary } from "@/lib/errors";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { questionIdSchema } from "./schemas";
import { giveConsent, saveAnswer, submitSurvey, type SurveyResult } from "./service";

const REQUESTS_PER_MINUTE_BY_IP = { max: 600, windowSeconds: 60 };

/** Rotas públicas, protegidas pelo link assinado e por um limite geral por endereço. */
async function guarded(operation: () => Promise<SurveyResult>): Promise<SurveyResult> {
  try {
    const ip = getClientIp(await headers());
    if (!(await consumeRateLimit(`survey-ip:${ip}`, REQUESTS_PER_MINUTE_BY_IP))) {
      return { ok: false, reason: "rate_limited" };
    }
    return await operation();
  } catch (error) {
    // Nunca registra a resposta nem o link.
    console.error("Falha em uma operação do questionário", errorSummary(error));
    throw new Error("Não foi possível concluir.");
  }
}

export async function giveConsentAction(token: string) {
  return guarded(() => giveConsent(String(token)));
}

export async function saveAnswerAction(token: string, questionId: string, value: string) {
  const parsedId = questionIdSchema.safeParse(questionId);
  if (!parsedId.success || typeof value !== "string") {
    return { ok: false, reason: "invalid_answer" } as const;
  }
  return guarded(() => saveAnswer(String(token), parsedId.data, value));
}

export async function submitSurveyAction(token: string) {
  return guarded(() => submitSurvey(String(token)));
}
