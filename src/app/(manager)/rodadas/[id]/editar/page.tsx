import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/guards";
import { getRemainingDailyEmails } from "@/modules/email/service";
import { DeleteDraftButton } from "@/modules/rounds/round-controls";
import { RoundForm } from "@/modules/rounds/round-form";
import { defaultDeadlineValue, toDateInputValue } from "@/modules/rounds/schemas";
import { getRoundDetail, listTeachersForRound } from "@/modules/rounds/service";

export const metadata: Metadata = { title: "Rascunho da rodada" };

interface EditRoundPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditRoundPage({ params }: EditRoundPageProps) {
  const manager = await requireManager();
  const { id } = await params;

  const round = await getRoundDetail(manager.schoolId, id);
  if (!round) notFound();
  if (round.status !== "DRAFT") redirect(`/rodadas/${id}` as Route);

  const [teachers, remainingDailyEmails] = await Promise.all([
    listTeachersForRound(manager.schoolId),
    getRemainingDailyEmails(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[44px] leading-[1.05]">Rascunho da rodada</h1>
      <RoundForm
        teachers={teachers}
        remainingDailyEmails={remainingDailyEmails}
        defaultClosesAt={defaultDeadlineValue()}
        initial={{
          id: round.id,
          title: round.title,
          closesAt: toDateInputValue(round.closesAt),
          inviteMessage: round.inviteMessage,
          autoReminders: round.autoReminders,
          teacherIds: round.invitations.flatMap((row) => (row.teacherId ? [row.teacherId] : [])),
        }}
      />
      <DeleteDraftButton roundId={round.id} />
    </div>
  );
}
