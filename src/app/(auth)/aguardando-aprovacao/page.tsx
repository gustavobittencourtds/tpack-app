import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/guards";
import { getHomePath, getUserAccess } from "@/modules/access/service";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export const metadata: Metadata = { title: "Aguardando aprovação" };

export default async function PendingApprovalPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/entrar");

  const access = await getUserAccess(session.user.id);
  const homePath = getHomePath(access);
  if (homePath !== "/aguardando-aprovacao") redirect(homePath);

  const isRejected = access.school?.status === "REJECTED";

  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-4xl">{isRejected ? "Cadastro não aprovado" : "Cadastro em análise"}</h1>
      <p className="text-muted">
        {isRejected
          ? "A solicitação de acesso não foi aprovada."
          : "Você receberá um e-mail assim que o acesso for liberado."}
      </p>
      <SignOutButton variant="outline" />
    </div>
  );
}
