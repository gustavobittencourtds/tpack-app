import { env } from "@/lib/env";
import { parseSignedToken, safeEqual, signLink } from "@/lib/signed-link";

/**
 * A validade faz parte da assinatura: reenviar o convite muda a data e invalida o link anterior. O
 * prefixo impede que a assinatura de um convite de professor sirva aqui, e vice-versa.
 */
function sign(inviteId: string, expiresAt: Date) {
  return signLink(`manager-invite.${inviteId}.${expiresAt.getTime()}`);
}

export function managerInviteLink(inviteId: string, expiresAt: Date) {
  const token = `${inviteId}.${sign(inviteId, expiresAt)}`;
  return `${env.APP_URL}/convite?token=${token}`;
}

export const parseManagerInviteToken = parseSignedToken;

export function managerInviteMatches(inviteId: string, expiresAt: Date, signature: string) {
  return safeEqual(sign(inviteId, expiresAt), signature);
}
