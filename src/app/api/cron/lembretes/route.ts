import { isCronRequest } from "@/lib/cron";
import { runAutoReminders } from "@/modules/rounds/auto-reminder-service";

export const maxDuration = 300;

/** Lembretes automáticos. A Vercel chama uma vez por dia, no horário de vercel.json. */
export async function GET(request: Request) {
  if (!isCronRequest(request.headers)) return new Response("Não autorizado", { status: 401 });

  return Response.json(await runAutoReminders(), { headers: { "Cache-Control": "no-store" } });
}
