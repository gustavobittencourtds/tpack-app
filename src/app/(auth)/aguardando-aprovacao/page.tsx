import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/guards";
import { getHomePath, getUserAccess } from "@/modules/access/service";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export const metadata: Metadata = { title: "Situação do acesso" };

const MESSAGES = {
  PENDING: {
    title: "Cadastro em análise",
    text: "Você receberá um e-mail assim que o acesso for liberado.",
  },
  REJECTED: {
    title: "Cadastro não aprovado",
    text: "A solicitação de acesso não foi aprovada.",
  },
  SUSPENDED: {
    title: "Acesso suspenso",
    text: "O acesso da sua escola foi suspenso pela administração do TPACK. Os professores, as rodadas e as respostas continuam guardados.",
  },
};

export default async function PendingApprovalPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/entrar");

  const access = await getUserAccess(session.user.id);
  const homePath = getHomePath(access);
  if (homePath !== "/aguardando-aprovacao") redirect(homePath);

  const status = access.school?.status;
  const { title, text } =
    MESSAGES[status === "REJECTED" || status === "SUSPENDED" ? status : "PENDING"];

  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-4xl">{title}</h1>
      <p className="text-muted">{text}</p>
      <SignOutButton variant="outline" />
    </div>
  );
}
