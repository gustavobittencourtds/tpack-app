import { randomUUID } from "node:crypto";
import type { Prisma, SchoolStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export interface UserAccess {
  isPlatformAdmin: boolean;
  school: { id: string; name: string; status: SchoolStatus } | null;
}

export async function getUserAccess(userId: string): Promise<UserAccess> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      isPlatformAdmin: true,
      membership: { select: { school: { select: { id: true, name: true, status: true } } } },
    },
  });

  return {
    isPlatformAdmin: user?.isPlatformAdmin ?? false,
    school: user?.membership?.school ?? null,
  };
}

/**
 * E-mail de contato de uma rodada: o de quem a enviou, se a pessoa ainda estiver na gestão. Senão, o
 * de quem está nela há mais tempo, para as dúvidas não irem a alguém que já saiu.
 */
export async function getRoundContactEmail(
  client: Prisma.TransactionClient,
  schoolId: string,
  userId: string | null,
) {
  const members = await client.schoolMember.findMany({
    where: { schoolId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { userId: true, user: { select: { email: true } } },
  });
  const contact = members.find((member) => member.userId === userId) ?? members[0];
  return contact?.user.email ?? null;
}

export async function getProfile(userId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true, createdAt: true },
  });
}

export async function updateUserName(userId: string, name: string) {
  await db.user.update({ where: { id: userId }, data: { name } });
}

/** A primeira tela de quem entrou. O administrador com escola própria começa pela escola. */
export function getHomePath(access: UserAccess) {
  if (access.school?.status === "APPROVED") return "/painel";
  if (access.isPlatformAdmin) return "/admin";
  return "/aguardando-aprovacao";
}

/**
 * Torna a conta administradora da plataforma, criando-a se preciso. A senha de uma conta nova é
 * definida pelo próprio dono em "Esqueci a senha", então nenhuma senha passa pelo comando.
 */
export async function promotePlatformAdmin(email: string, name: string) {
  const normalizedEmail = email.trim().toLowerCase();

  return db.user.upsert({
    where: { email: normalizedEmail },
    update: { isPlatformAdmin: true },
    create: { id: randomUUID(), email: normalizedEmail, name, isPlatformAdmin: true },
  });
}
