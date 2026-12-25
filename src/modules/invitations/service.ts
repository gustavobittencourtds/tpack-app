import { db } from "@/lib/db";
import { effectiveRoundStatus, responseStatus } from "@/modules/rounds/status";
import { parseInvitationToken, signatureMatches } from "./token";

export type InvitationLinkState =
  | { state: "invalid" }
  | { state: "replaced" }
  | { state: "cancelled" }
  | { state: "suspended"; schoolName: string }
  | { state: "closed"; schoolName: string }
  | { state: "submitted"; schoolName: string }
  | {
      state: "available";
      invitationId: string;
      schoolName: string;
      closesAt: Date;
    };

/** Resolve o link recebido por e-mail. O acesso vale só para o convite do próprio link. */
export async function resolveInvitationLink(token: string): Promise<InvitationLinkState> {
  const parsed = parseInvitationToken(token);
  if (!parsed) return { state: "invalid" };

  const invitation = await db.invitation.findUnique({
    where: { id: parsed.invitationId },
    include: {
      round: { include: { school: { select: { name: true, status: true } } } },
      submissions: { select: { status: true } },
    },
  });
  if (!invitation) return { state: "invalid" };

  const { invitationId, signature } = parsed;
  if (!signatureMatches(invitationId, invitation.tokenVersion, signature)) {
    // Um link antigo e verdadeiro merece explicação diferente de um link falso.
    for (let version = invitation.tokenVersion - 1; version >= 1; version -= 1) {
      if (signatureMatches(invitationId, version, signature)) return { state: "replaced" };
    }
    return { state: "invalid" };
  }

  const schoolName = invitation.round.school.name;
  const status = responseStatus(invitation);

  if (status === "CANCELLED" || !invitation.teacherId) return { state: "cancelled" };
  if (status === "SUBMITTED") return { state: "submitted", schoolName };
  if (invitation.round.school.status !== "APPROVED") return { state: "suspended", schoolName };
  if (effectiveRoundStatus(invitation.round) !== "OPEN") return { state: "closed", schoolName };

  return { state: "available", invitationId, schoolName, closesAt: invitation.round.closesAt };
}
