import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";
import { getRemainingDailyEmails } from "@/modules/email/service";
import { RoundForm } from "@/modules/rounds/round-form";
import { defaultDeadlineValue } from "@/modules/rounds/schemas";
import { listTeachersForRound } from "@/modules/rounds/service";

export const metadata: Metadata = { title: "Nova rodada" };

export default async function NewRoundPage() {
  const manager = await requireManager();

  const [teachers, remainingDailyEmails] = await Promise.all([
    listTeachersForRound(manager.schoolId),
    getRemainingDailyEmails(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[44px] leading-[1.05]">Nova rodada</h1>
      <RoundForm
        teachers={teachers}
        remainingDailyEmails={remainingDailyEmails}
        defaultClosesAt={defaultDeadlineValue()}
      />
    </div>
  );
}
