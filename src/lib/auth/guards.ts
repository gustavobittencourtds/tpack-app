import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth/auth";
import { getHomePath, getUserAccess } from "@/modules/access/service";

export const getCurrentSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);

/** Para onde mandar quem já entrou, ou null para visitantes. */
export const getSignedInHomePath = cache(async () => {
  const session = await getCurrentSession();
  if (!session) return null;
  return getHomePath(await getUserAccess(session.user.id));
});

export interface ManagerContext {
  userId: string;
  userName: string;
  schoolId: string;
  schoolName: string;
  isPlatformAdmin: boolean;
}

/**
 * Único ponto de entrada das operações do gestor. Toda página e action precisa chamá-la, porque
 * o layout não é executado de novo em navegações internas. O schoolId devolvido aqui é o único
 * aceito pelos services: ele nunca vem do navegador.
 */
export const requireManager = cache(async (): Promise<ManagerContext> => {
  const session = await getCurrentSession();
  if (!session) redirect("/entrar");

  const access = await getUserAccess(session.user.id);
  if (access.school?.status === "APPROVED") {
    return {
      userId: session.user.id,
      userName: session.user.name,
      schoolId: access.school.id,
      schoolName: access.school.name,
      isPlatformAdmin: access.isPlatformAdmin,
    };
  }

  redirect(getHomePath(access));
});

export const requirePlatformAdmin = cache(async () => {
  const session = await getCurrentSession();
  if (!session) redirect("/entrar");

  const access = await getUserAccess(session.user.id);
  // Quem não é administrador não deve nem saber que a área existe.
  if (!access.isPlatformAdmin) notFound();

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    school: access.school,
  };
});
