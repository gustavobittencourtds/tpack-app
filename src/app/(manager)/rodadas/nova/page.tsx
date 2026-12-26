import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { requireManager } from "@/lib/auth/guards";
import { getRemainingDailyEmails } from "@/modules/email/service";
import { RoundForm } from "@/modules/rounds/round-form";
import { defaultDeadlineValue } from "@/modules/rounds/schemas";
import { getRoundToRepeat, listTeachersForRound } from "@/modules/rounds/service";

export const metadata: Metadata = { title: "Nova rodada" };

interface NewRoundPageProps {
  searchParams: Promise<{ repetir?: string | string[] }>;
}

function RepeatNotice({
  label,
  unavailableCount,
  otherCount,
}: {
  label: string;
  unavailableCount: number;
  otherCount: number;
}) {
  return (
    <Alert role="status" className="flex flex-col gap-1 font-normal">
      <p className="font-medium">
        Os professores, a mensagem e os lembretes vieram de {label}. Confira antes de enviar.
      </p>
      {unavailableCount > 0 && (
        <p>
          {unavailableCount === 1
            ? "1 professor ficou de fora, porque foi arquivado ou excluído."
            : `${unavailableCount} professores ficaram de fora, porque foram arquivados ou excluídos.`}
        </p>
      )}
      {otherCount > 0 && (
        <p>
          {otherCount === 1
            ? "1 professor cadastrado não participou dela e está desmarcado."
            : `${otherCount} professores cadastrados não participaram dela e estão desmarcados.`}
        </p>
      )}
    </Alert>
  );
}

export default async function NewRoundPage({ searchParams }: NewRoundPageProps) {
  const manager = await requireManager();
  const { repetir } = await searchParams;

  const [teachers, remainingDailyEmails, source] = await Promise.all([
    listTeachersForRound(manager.schoolId),
    getRemainingDailyEmails(),
    typeof repetir === "string" ? getRoundToRepeat(manager.schoolId, repetir) : undefined,
  ]);
  if (source === null) notFound();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[44px] leading-[1.05]">Nova rodada</h1>
      {source && (
        <RepeatNotice
          label={source.label}
          unavailableCount={source.unavailableCount}
          otherCount={teachers.length - source.teacherIds.length}
        />
      )}
      <RoundForm
        key={String(repetir)}
        teachers={teachers}
        remainingDailyEmails={remainingDailyEmails}
        defaultClosesAt={defaultDeadlineValue()}
        initial={source}
      />
    </div>
  );
}
