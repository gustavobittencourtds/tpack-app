import { env } from "@/lib/env";
import { safeEqual } from "@/lib/signed-link";

/** A Vercel manda CRON_SECRET no cabeçalho de cada tarefa agendada. Sem ele, ninguém a dispara. */
export function isCronRequest(headers: Headers) {
  const authorization = headers.get("authorization");
  if (!env.CRON_SECRET || !authorization) return false;
  return safeEqual(`Bearer ${env.CRON_SECRET}`, authorization);
}
