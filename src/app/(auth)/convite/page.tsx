import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { AcceptInviteForm } from "@/modules/managers/accept-invite-form";
import { resolveManagerInvite, type ManagerInviteState } from "@/modules/managers/service";

export const metadata: Metadata = { title: "Convite para a gestão", robots: { index: false } };

interface ManagerInvitePageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

function problemText(invite: Exclude<ManagerInviteState, { state: "available" }>) {
  switch (invite.state) {
    case "invalid":
      return "Este convite não vale mais. Ele pode ter sido aceito, cancelado ou trocado por outro. Abra o e-mail mais recente ou peça um novo à gestão da escola.";
    case "expired":
      return "Este convite venceu. Peça à gestão da escola para reenviá-lo.";
    case "unavailable":
      return `O acesso de ${invite.schoolName} ao TPACK não está liberado agora. Fale com a gestão da escola.`;
    case "has-school":
      return `Este e-mail já está ligado a uma escola, e cada e-mail só pode estar em uma. Para entrar na gestão de ${invite.schoolName}, peça o convite em outro endereço.`;
  }
}

export default async function ManagerInvitePage({ searchParams }: ManagerInvitePageProps) {
  const { token } = await searchParams;
  const invite: ManagerInviteState =
    typeof token === "string" ? await resolveManagerInvite(token) : { state: "invalid" };

  if (invite.state !== "available") {
    return (
      <div className="flex flex-col gap-8">
        <h1 className="text-4xl">Convite para a gestão</h1>
        <div className="flex flex-col items-start gap-4">
          <Alert variant="danger" role="alert">
            {problemText(invite)}
          </Alert>
          <Link href="/entrar" className="text-primary min-h-11 py-2.5 font-semibold underline">
            Ir para o login
          </Link>
        </div>
      </div>
    );
  }

  const needsAccount = invite.userId === null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl">Convite para a gestão</h1>
        <p className="text-muted">
          Você vai administrar <strong className="text-ink">{invite.schoolName}</strong> no TPACK:
          cadastrar professores, enviar rodadas e ver os resultados.{" "}
          {needsAccount
            ? "Crie a sua conta para aceitar."
            : "A sua conta já existe, falta só aceitar."}
        </p>
      </div>
      <AcceptInviteForm token={String(token)} email={invite.email} needsAccount={needsAccount} />
    </div>
  );
}
