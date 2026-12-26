import { env } from "@/lib/env";
import { parseSignedToken, safeEqual, signLink } from "@/lib/signed-link";

/**
 * O link é derivado do convite e da versão, em vez de ser guardado no banco. Assim, um vazamento
 * do banco não expõe os links, o lembrete reaproveita o mesmo endereço, e aumentar a versão
 * invalida os anteriores.
 */
function sign(invitationId: string, version: number) {
  return signLink(`${invitationId}.${version}`);
}

export function createInvitationToken(invitationId: string, version: number) {
  return `${invitationId}.${sign(invitationId, version)}`;
}

export function invitationLink(invitationId: string, version: number) {
  return `${env.APP_URL}/q/${createInvitationToken(invitationId, version)}`;
}

export function parseInvitationToken(token: string) {
  const parsed = parseSignedToken(token);
  return parsed && { invitationId: parsed.id, signature: parsed.signature };
}

export function signatureMatches(invitationId: string, version: number, signature: string) {
  return safeEqual(sign(invitationId, version), signature);
}
