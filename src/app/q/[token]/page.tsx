import type { Metadata } from "next";
import type { ReactNode } from "react";
import { formatDate } from "@/lib/format";
import { loadSurvey } from "@/modules/survey/service";
import { SurveyFlow } from "@/modules/survey/survey-flow";

export const metadata: Metadata = {
  title: "Questionário",
  robots: { index: false, follow: false },
};

interface SurveyPageProps {
  params: Promise<{ token: string }>;
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main
      id="conteudo"
      className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-4 py-10"
    >
      <h1 className="text-4xl">{title}</h1>
      <p className="text-muted text-lg leading-relaxed">{children}</p>
    </main>
  );
}

export default async function SurveyPage({ params }: SurveyPageProps) {
  const { token } = await params;
  const { link, view } = await loadSurvey(token);

  switch (link.state) {
    case "invalid":
      return (
        <Message title="Link inválido">
          Confira se copiou o endereço inteiro ou peça um novo link à sua escola.
        </Message>
      );
    case "replaced":
      return (
        <Message title="Este link foi substituído">
          Sua escola enviou um link mais recente por e-mail. Use o último que você recebeu.
        </Message>
      );
    case "cancelled":
      return (
        <Message title="Convite cancelado">
          Este convite não está mais ativo. Em caso de dúvida, fale com a sua escola.
        </Message>
      );
    case "suspended":
      return (
        <Message title="Questionário pausado">
          O questionário de {link.schoolName} não está recebendo respostas no momento. Em caso de
          dúvida, fale com a sua escola.
        </Message>
      );
    case "closed":
      return (
        <Message title="Prazo encerrado">
          A rodada de {link.schoolName} terminou e não recebe mais respostas.
        </Message>
      );
    case "submitted":
      return (
        <Message title="Resposta já enviada">
          Sua resposta para {link.schoolName} foi registrada. Obrigado por participar.
        </Message>
      );
    case "available":
      if (view.state !== "available") return null;
      return (
        <SurveyFlow
          token={token}
          schoolName={view.schoolName}
          deadlineLabel={formatDate(view.closesAt)}
          contactEmail={view.contactEmail}
          intro={view.intro}
          hasConsented={view.hasConsented}
          sections={view.sections}
          initialAnswers={view.answers}
        />
      );
  }
}
