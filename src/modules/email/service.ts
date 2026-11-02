import { runInBackground } from "@/lib/background";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getEmailProvider } from "./provider";
import { renderOutboxEmail, renderPasswordResetEmail, type OutboxEmail } from "./templates";

const MAX_ATTEMPTS = 5;
/** Um envio interrompido no meio fica como SENDING. Depois deste prazo, pode ser retomado. */
const STALE_SENDING_MS = 10 * 60 * 1000;
const MAX_ERROR_LENGTH = 300;

export async function enqueueEmail(
  tx: Prisma.TransactionClient,
  email: OutboxEmail & { recipient: string; schoolId?: string },
) {
  const { id } = await tx.emailOutbox.create({
    data: {
      type: email.type,
      recipient: email.recipient,
      payload: email.payload,
      schoolId: email.schoolId,
    },
    select: { id: true },
  });
  return id;
}

/** Envia um e-mail da fila. A troca de status garante que só uma execução o envie. */
export async function deliverEmail(id: string) {
  const { count } = await db.emailOutbox.updateMany({
    where: {
      id,
      attempts: { lt: MAX_ATTEMPTS },
      OR: [
        { status: { in: ["PENDING", "FAILED"] } },
        { status: "SENDING", updatedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) } },
      ],
    },
    data: { status: "SENDING", attempts: { increment: 1 } },
  });
  if (count === 0) return;

  const row = await db.emailOutbox.findUniqueOrThrow({ where: { id } });

  try {
    const email = renderOutboxEmail({ type: row.type, payload: row.payload } as OutboxEmail);
    await getEmailProvider().send({ to: row.recipient, ...email });
    await db.emailOutbox.update({
      where: { id },
      data: { status: "SENT", sentAt: new Date(), lastError: null },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    await db.emailOutbox.update({
      where: { id },
      data: { status: "FAILED", lastError: message.slice(0, MAX_ERROR_LENGTH) },
    });
    console.error(`Falha ao enviar o e-mail ${id} (${row.type})`);
  }
}

export function deliverInBackground(ids: string[]) {
  runInBackground(
    Promise.all(ids.map(deliverEmail)).catch(() => console.error("Falha ao processar a fila")),
  );
}

export async function countFailedPlatformEmails() {
  return db.emailOutbox.count({ where: { status: "FAILED", attempts: { lt: MAX_ATTEMPTS } } });
}

export async function retryFailedPlatformEmails() {
  const rows = await db.emailOutbox.findMany({
    where: { status: "FAILED", attempts: { lt: MAX_ATTEMPTS } },
    select: { id: true },
    take: 20,
  });
  await Promise.all(rows.map(({ id }) => deliverEmail(id)));
  return rows.length;
}

/**
 * Não passa pela fila, porque o link é uma credencial e não pode ficar gravado no banco.
 * Roda em segundo plano para a resposta não revelar, pelo tempo, se o e-mail existe.
 */
export async function sendPasswordResetEmail(to: string, url: string) {
  try {
    await getEmailProvider().send({ to, ...renderPasswordResetEmail(url) });
  } catch {
    console.error("Falha ao enviar o e-mail de redefinição de senha");
  }
}
