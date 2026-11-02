import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * O link é derivado do convite e da versão, em vez de ser guardado no banco. Assim, um vazamento
 * do banco não expõe os links, o lembrete reaproveita o mesmo endereço, e aumentar a versão
 * invalida os anteriores.
 */
function sign(invitationId: string, version: number) {
  return createHmac("sha256", env.INVITATION_LINK_SECRET)
    .update(`${invitationId}.${version}`)
    .digest("base64url");
}

export function createInvitationToken(invitationId: string, version: number) {
  return `${invitationId}.${sign(invitationId, version)}`;
}

export function invitationLink(invitationId: string, version: number) {
  return `${env.APP_URL}/q/${createInvitationToken(invitationId, version)}`;
}

export function parseInvitationToken(token: string) {
  const match = /^([A-Za-z0-9]{1,64})\.([A-Za-z0-9_-]{1,128})$/.exec(token);
  return match ? { invitationId: String(match[1]), signature: String(match[2]) } : null;
}

export function signatureMatches(invitationId: string, version: number, signature: string) {
  const expected = Buffer.from(sign(invitationId, version));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
