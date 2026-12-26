import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/format";
import { constructLabel } from "@/modules/reports/constructs";
import { Evolution, type EvolutionRow } from "@/modules/reports/evolution";
import { LowMeanTag, MeanBar } from "@/modules/reports/mean-bar";
import { getTeacherHistory, type SubmissionView } from "@/modules/reports/service";
import { RESPONSE_LABELS } from "@/modules/rounds/labels";

export const metadata: Metadata = { title: "Professor" };

interface TeacherPageProps {
  params: Promise<{ id: string }>;
}

function Answers({ view }: { view: SubmissionView }) {
  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-3">
        {view.sections
          .filter((section) => section.kind === "CONSTRUCT")
          .map((section) => (
            <li key={section.key}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm font-medium">{constructLabel(section)}</span>
                <LowMeanTag value={section.score} />
              </div>
              <div className="mt-1">
                <MeanBar value={section.score} label={section.title} />
              </div>
            </li>
          ))}
      </ul>
      <details className="border-line rounded-xl border">
        <summary className="hover:bg-page flex min-h-11 cursor-pointer items-center rounded-xl px-4 font-semibold">
          Ver todas as respostas
        </summary>
        <div className="border-line border-t px-4 pb-2">
          {view.sections.map((section) => (
            <section key={section.key} className="pt-4">
              <h4 className="font-semibold">{section.title}</h4>
              <dl className="mt-1">
                {section.answers.map((answer) => (
                  <div
                    key={answer.questionId}
                    className={
                      section.kind === "CLOSING"
                        ? "border-line border-t py-2.5"
                        : "border-line flex items-baseline justify-between gap-4 border-t py-2.5"
                    }
                  >
                    <dt className="min-w-0 text-sm">{answer.text}</dt>
                    <dd
                      className={
                        section.kind === "CLOSING"
                          ? "mt-1 text-sm wrap-break-word whitespace-pre-line"
                          : "shrink-0 font-bold tabular-nums"
                      }
                    >
                      {answer.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </details>
    </div>
  );
}

export default async function TeacherPage({ params }: TeacherPageProps) {
  const manager = await requireManager();
  const { id } = await params;

  const history = await getTeacherHistory(manager.schoolId, id);
  if (!history) notFound();

  const { teacher, rounds } = history;
  // O histórico vem da rodada mais nova para a mais antiga. A evolução é na ordem do tempo.
  const answered = rounds.flatMap(({ label, current }) => (current ? [{ label, current }] : []));
  answered.reverse();
  const evolution = (answered[0]?.current.sections ?? []).flatMap((section): EvolutionRow[] => {
    const values = answered.flatMap(({ current }) => {
      const score = current.sections.find(({ key }) => key === section.key)?.score;
      return score === null || score === undefined ? [] : [score];
    });
    return section.kind === "CONSTRUCT" && values.length === answered.length
      ? [{ key: section.key, label: constructLabel(section), values }]
      : [];
  });
  const hasAnswers = rounds.some((round) => round.current || round.previous.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/professores" className="text-primary text-sm font-semibold underline">
          Voltar para professores
        </Link>
        <h1 className="mt-3 text-[clamp(2rem,5vw,2.75rem)] leading-[1.05] wrap-break-word">
          {teacher.name}
        </h1>
        <p className="text-muted mt-2 wrap-break-word">
          {[teacher.email, teacher.area, teacher.stage].filter(Boolean).join(" · ")}
          {teacher.isArchived && " · Arquivado"}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={`/professores/${teacher.id}/editar` as Route}
            className={buttonVariants({ variant: "outline" })}
          >
            Editar
          </Link>
          {hasAnswers && (
            <>
              {/* Arquivos gerados no servidor: o Link do Next tentaria tratá-los como páginas. No CSV, o
                  download é explícito porque o WebKit no Linux não o iniciava só pelo cabeçalho. */}
              <a
                href={`/professores/${teacher.id}/exportar/respostas.pdf`}
                className={buttonVariants({ variant: "outline" })}
              >
                Exportar PDF
              </a>
              <a
                href={`/professores/${teacher.id}/exportar/respostas.csv`}
                download
                className={buttonVariants({ variant: "outline" })}
              >
                Exportar CSV
              </a>
            </>
          )}
        </div>
      </header>

      {answered.length > 1 && evolution.length > 0 && (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <h2 className="text-2xl">Evolução</h2>
          <p className="text-muted mt-1 mb-4 text-sm">
            A nota em cada construto, da primeira para a última rodada respondida.
          </p>
          <Evolution rows={evolution} rounds={answered.map(({ label }) => label)} />
        </section>
      )}

      {rounds.length === 0 ? (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <p className="text-muted">Este professor ainda não participou de nenhuma rodada.</p>
        </section>
      ) : (
        rounds.map((round) => (
          <section
            key={round.roundId}
            className="border-line bg-surface flex flex-col gap-4 rounded-[18px] border p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-2xl">
                <Link
                  href={`/rodadas/${round.roundId}` as Route}
                  className="underline-offset-2 hover:underline"
                >
                  {round.label}
                </Link>
              </h2>
              <p className="text-muted text-sm">
                {round.current?.submittedAt
                  ? `Respondeu em ${formatDateTime(round.current.submittedAt)}`
                  : `${RESPONSE_LABELS[round.response]} · prazo até ${formatDate(round.closesAt)}`}
              </p>
            </div>

            {round.current && <Answers view={round.current} />}

            {round.previous.map((view) => (
              <details key={view.id} className="bg-page rounded-xl">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold">
                  Resposta anterior, substituída
                  {view.submittedAt && ` (enviada em ${formatDateTime(view.submittedAt)})`}
                </summary>
                <div className="px-4 pb-4">
                  <Answers view={view} />
                </div>
              </details>
            ))}
          </section>
        ))
      )}
    </div>
  );
}
