import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { errorSummary } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getEmailProvider } from "@/modules/email/provider";
import { deliverInBackground, enqueueEmail } from "@/modules/email/service";
import { renderEmailConfirmation } from "@/modules/email/templates";

export const CONFIRMATION_LINK_SECONDS = 60 * 60 * 24;

/** Entrar sem ter confirmado envia outro link. O limite protege a caixa de entrada do dono. */
const CONFIRMATION_RULE = { max: 3, windowSeconds: 60 * 60 };

/**
 * Não passa pela fila, porque o link é uma credencial e não pode ficar gravado no banco. Ele abre
 * uma tela com um botão: programas que visitam os links dos e-mails não confirmam por engano.
 */
export async function sendEmailConfirmation(email: string, token: string) {
  try {
    if (!(await consumeRateLimit(`email-confirmation:${email}`, CONFIRMATION_RULE))) return;
    const url = `${env.APP_URL}/confirmar-email?token=${encodeURIComponent(token)}`;
    await getEmailProvider().send({ to: email, ...renderEmailConfirmation(url) });
  } catch (error) {
    console.error("Falha ao enviar o e-mail de confirmação", errorSummary(error));
  }
}

/**
 * Marca o e-mail como confirmado. Só então o pedido da escola chega aos administradores, para eles
 * não analisarem cadastros feitos com o e-mail de outra pessoa.
 */
export async function confirmEmail(userId: string) {
  const emailIds = await db.$transaction(async (tx) => {
    // Só a primeira confirmação avisa os administradores, mesmo com dois cliques seguidos.
    const { count } = await tx.user.updateMany({
      where: { id: userId, emailVerified: false },
      data: { emailVerified: true },
    });
    if (count === 0) return [];

    const membership = await tx.schoolMember.findUnique({
      where: { userId },
      select: {
        user: { select: { name: true, email: true } },
        school: { select: { name: true, status: true } },
      },
    });
    if (membership?.school.status !== "PENDING") return [];

    const { user, school } = membership;
    const admins = await tx.user.findMany({
      where: { isPlatformAdmin: true },
      select: { email: true },
    });
    return Promise.all(
      admins.map((admin) =>
        enqueueEmail(tx, {
          type: "NEW_SCHOOL_REQUEST",
          recipient: admin.email,
          payload: {
            schoolName: school.name,
            managerName: user.name,
            managerEmail: user.email,
            reviewUrl: `${env.APP_URL}/admin`,
          },
        }),
      ),
    );
  });
  deliverInBackground(emailIds);
}
