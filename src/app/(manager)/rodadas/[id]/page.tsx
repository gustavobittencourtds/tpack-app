import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { parseReportFilters } from "@/modules/reports/filters";
import { RoundReportView } from "@/modules/reports/round-report";
import { getRoundReport } from "@/modules/reports/service";
import { formatDate, formatDateTime } from "@/lib/format";
import { InvitationActions } from "@/modules/rounds/invitation-actions";
import { RESPONSE_LABELS, ROUND_STATUS_LABELS } from "@/modules/rounds/labels";
import { RoundControls } from "@/modules/rounds/round-controls";
import { toDateInputValue } from "@/modules/rounds/schemas";
import { SendProgress } from "@/modules/rounds/send-progress";
import { getRoundDetail, listTeachersForRound, type InvitationRow } from "@/modules/rounds/service";
import { roundLabel } from "@/modules/rounds/status";
import { parseRoundTab, roundTabHref, type RoundTab } from "@/modules/rounds/tabs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Rodada" };

interface RoundPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function deliveryNote(row: InvitationRow, isOpen: boolean) {
  if (row.response === "CANCELLED" || row.response === "SUBMITTED") return null;
  if (row.deliveryStatus === "FAILED") return { text: "E-mail não entregue", isError: true };
  if (row.deliveryStatus === "PENDING") {
    return { text: isOpen ? "E-mail aguardando envio" : "Convite não enviado", isError: false };
  }
  if (row.lastReminderAt) {
    return { text: `Lembrado em ${formatDateTime(row.lastReminderAt)}`, isError: false };
  }
  if (row.lastSentAt) {
    return { text: `Convite enviado em ${formatDateTime(row.lastSentAt)}`, isError: false };
  }
  return null;
}

export default async function RoundPage({ params, searchParams }: RoundPageProps) {
  const manager = await requireManager();
  const { id } = await params;
  const query = await searchParams;

  const round = await getRoundDetail(manager.schoolId, id);
  if (!round) notFound();
  if (round.status === "DRAFT") redirect(`/rodadas/${id}/editar` as Route);

  const isOpen = round.effectiveStatus === "OPEN";
  const tab = parseRoundTab(query.aba, round.answered);
  const filters = parseReportFilters(query);
  const report = tab === "professores" ? null : await getRoundReport(manager.schoolId, id, filters);

  const activeTeacherIds = new Set(
    round.invitations.flatMap((row) =>
      row.teacherId && row.response !== "CANCELLED" ? [row.teacherId] : [],
    ),
  );
  const teachers =
    isOpen && tab === "professores" ? await listTeachersForRound(manager.schoolId) : [];
  const availableTeachers = teachers.filter((teacher) => !activeTeacherIds.has(teacher.id));
  const hasPending = round.invitations.some(
    (row) => row.response !== "CANCELLED" && row.response !== "SUBMITTED" && row.teacherId,
  );

  const tabs: { key: RoundTab; label: string }[] = [
    { key: "resumo", label: "Resumo" },
    { key: "questoes", label: "Questões" },
    { key: "professores", label: `Professores (${round.invited})` },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/rodadas" className="text-primary text-sm font-semibold underline">
          Voltar para rodadas
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h1 className="min-w-0 flex-[1_1_320px] text-[clamp(2rem,5vw,2.75rem)] leading-[1.05]">
            {roundLabel(round)}
          </h1>
          <Link
            href={`/rodadas/nova?repetir=${round.id}` as Route}
            className={buttonVariants({ variant: "outline" })}
          >
            Repetir rodada
          </Link>
        </div>
        <p className="text-muted mt-3">
          <strong className="text-ink font-semibold">
            {ROUND_STATUS_LABELS[round.effectiveStatus]}
          </strong>{" "}
          · {round.answered} de {round.invited} responderam ({round.responseRate}%) ·{" "}
          {isOpen ? "encerra em" : "prazo até"} {formatDate(round.closesAt)}
          {isOpen && tab !== "professores" && (
            <>
              {" · "}
              <Link
                href={roundTabHref(round.id, "professores", filters)}
                className="text-primary font-semibold underline"
              >
                Prorrogar ou encerrar
              </Link>
            </>
          )}
        </p>
        <nav aria-label="Seções da rodada" className="border-line-strong mt-5 border-b">
          <ul className="-mb-px flex gap-1">
            {tabs.map(({ key, label }) => (
              <li key={key}>
                <Link
                  href={roundTabHref(round.id, key, filters)}
                  scroll={false}
                  aria-current={key === tab ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 items-center border-b-[3px] px-3 font-semibold sm:px-5",
                    key === tab
                      ? "border-primary text-primary"
                      : "text-muted hover:text-ink border-transparent",
                  )}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <SendProgress
        roundId={round.id}
        pending={round.pendingEmails}
        autoStart={query.enviar === "1"}
      />

      {report && tab !== "professores" && (
        <RoundReportView
          report={report}
          tab={tab}
          openQuestion={typeof query.questao === "string" ? query.questao : null}
        />
      )}

      {tab === "professores" && (
        <>
          <RoundControls
            roundId={round.id}
            isOpen={isOpen}
            closesAt={toDateInputValue(round.closesAt)}
            lastReminderLabel={round.lastReminderAt ? formatDateTime(round.lastReminderAt) : null}
            availableTeachers={availableTeachers}
            hasPending={hasPending}
            autoReminders={round.autoReminders}
            nextAutoReminderLabel={
              round.nextAutoReminderAt ? formatDate(round.nextAutoReminderAt) : null
            }
          />

          <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
            <h2 className="text-2xl">Professores e convites</h2>
            <p className="text-muted mt-1 text-sm">
              Situação de cada convite. Daqui você reenvia o link ou cancela um convite pendente.
            </p>
            <ul className="mt-3">
              {round.invitations.map((row) => {
                const note = deliveryNote(row, isOpen);
                const canAct =
                  isOpen && row.teacherId && !row.isTeacherArchived && row.response !== "CANCELLED";

                return (
                  <li
                    key={row.id}
                    className="border-line grid gap-x-6 gap-y-3 border-t py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_17rem] lg:items-center"
                  >
                    <div className="min-w-0">
                      {row.teacherId ? (
                        <Link
                          href={`/professores/${row.teacherId}` as Route}
                          className="font-semibold wrap-break-word underline-offset-2 hover:underline"
                        >
                          {row.teacherName}
                        </Link>
                      ) : (
                        <p className="font-semibold wrap-break-word">{row.teacherName}</p>
                      )}
                      {row.teacherEmail && (
                        <p className="text-muted mt-0.5 wrap-break-word">{row.teacherEmail}</p>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium">
                        {RESPONSE_LABELS[row.response]}
                        {row.submittedAt && ` em ${formatDateTime(row.submittedAt)}`}
                      </p>
                      {note && (
                        <p
                          className={
                            note.isError
                              ? "text-danger mt-0.5 text-sm"
                              : "text-muted mt-0.5 text-sm"
                          }
                        >
                          {note.text}
                        </p>
                      )}
                      {row.deliveryStatus === "FAILED" && row.teacherId && (
                        <Link
                          href={`/professores/${row.teacherId}/editar` as Route}
                          className="text-primary mt-0.5 inline-flex min-h-11 items-center text-sm font-semibold underline"
                        >
                          Corrigir o e-mail
                        </Link>
                      )}
                      {row.isTeacherArchived && (
                        <p className="text-muted mt-0.5 text-sm">Professor arquivado</p>
                      )}
                    </div>
                    {canAct && (
                      <InvitationActions
                        invitationId={row.id}
                        teacherName={row.teacherName}
                        response={row.response}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
