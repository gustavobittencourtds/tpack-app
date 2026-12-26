import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { questionHref, roundTabHref, type RoundTab } from "@/modules/rounds/tabs";
import {
  CONSTRUCT_SUGGESTION_LABEL,
  CONSTRUCT_SUGGESTION_SOURCE,
  constructSuggestion,
} from "./construct-suggestions";
import { CONSTRUCT_DESCRIPTIONS, constructLabel } from "./constructs";
import { DISTRIBUTION_LEGEND } from "./distribution";
import { DistributionPlot } from "./distribution-plot";
import { filtersQuery } from "./filters";
import { GroupComparisonTable } from "./group-comparison";
import { LowMeanTag, MeanBar } from "./mean-bar";
import { NO_PRIORITIES, PRIORITIES_RULE } from "./priorities";
import type { RoundReport, SectionResult } from "./service";
import { formatNumber } from "./statistics";

const card = "border-line bg-surface rounded-[18px] border p-4 sm:p-6";
const cardTitle = "font-display text-xl font-bold tracking-tight";

function SectionDetail({
  section,
  openQuestion,
}: {
  section: SectionResult;
  openQuestion: string | null;
}) {
  const suggestion = constructSuggestion(section);
  return (
    <section id={`construto-${section.key}`} className={`${card} scroll-mt-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className={cardTitle}>{constructLabel(section)}</h3>
        {section.kind === "CONSTRUCT" && section.construct && (
          <p className="text-muted text-sm">
            Nota do construto:{" "}
            <strong className="text-ink">{formatNumber(section.construct.mean)}</strong>
          </p>
        )}
      </div>
      {CONSTRUCT_DESCRIPTIONS[section.key] && (
        <p className="text-muted mt-1 max-w-3xl text-sm">{CONSTRUCT_DESCRIPTIONS[section.key]}</p>
      )}
      {suggestion && (
        <p className="bg-page mt-4 max-w-3xl rounded-xl p-4">
          <strong>{CONSTRUCT_SUGGESTION_LABEL}</strong> {suggestion}
        </p>
      )}
      {section.kind === "CONSTRUCT" && section.construct && section.scores.length > 1 && (
        <div className="mt-5">
          <h4 className="text-sm font-semibold">Notas dos professores no construto</h4>
          <p className="text-muted text-sm">O gráfico mostra {DISTRIBUTION_LEGEND}</p>
          <div className="mt-2">
            <DistributionPlot
              values={section.scores}
              label={`Notas dos professores em ${section.title}`}
            />
          </div>
        </div>
      )}
      <ul className="mt-3 flex flex-col gap-2">
        {section.questions.map((question) => (
          <li key={question.id} id={`questao-${question.id}`} className="scroll-mt-4">
            <details
              open={question.id === openQuestion}
              className="group border-line rounded-xl border"
            >
              <summary className="hover:bg-page flex min-h-11 cursor-pointer list-none flex-col gap-2 rounded-xl p-3 sm:p-4">
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium">{question.text}</span>
                  <span
                    aria-hidden="true"
                    className="text-primary shrink-0 text-sm font-semibold group-open:hidden"
                  >
                    Ver detalhes
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-primary hidden shrink-0 text-sm font-semibold group-open:inline"
                  >
                    Fechar
                  </span>
                </span>
                <MeanBar value={question.statistics?.mean ?? null} label={question.text} />
                <LowMeanTag value={question.statistics?.mean ?? null} />
              </summary>
              {question.statistics && question.values.length > 1 && (
                <div className="border-line border-t px-3 py-4 sm:px-4">
                  <h4 className="text-sm font-semibold">Distribuição das respostas</h4>
                  <p className="text-muted text-sm">O gráfico mostra {DISTRIBUTION_LEGEND}</p>
                  <div className="mt-3">
                    <DistributionPlot values={question.values} label={question.text} />
                  </div>
                </div>
              )}
              {question.readings.length > 0 && (
                <ul className="border-line border-t px-3 sm:px-4">
                  {question.readings.map((item) => (
                    <li
                      key={item.key}
                      className="border-line grid gap-x-6 gap-y-2 border-b py-4 last:border-b-0 md:grid-cols-3"
                    >
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="font-display text-2xl font-bold tabular-nums">{item.value}</p>
                        <p className="text-muted text-sm">{item.definition}</p>
                      </div>
                      <p>
                        <span className="text-primary block text-sm font-semibold">
                          Interpretação
                        </span>
                        {item.interpretation}
                      </p>
                      <p>
                        <span className="text-primary block text-sm font-semibold">Sugestão</span>
                        {item.suggestion}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Filters({ report, tab }: { report: RoundReport; tab: RoundTab }) {
  const fields = [
    {
      name: "area",
      label: "Área",
      value: report.filters.area,
      options: report.filters.areaOptions,
    },
    {
      name: "etapa",
      label: "Etapa",
      value: report.filters.stage,
      options: report.filters.stageOptions,
    },
  ].filter((field) => field.options.length > 0);
  if (fields.length === 0) return null;

  return (
    <form
      aria-label="Filtros"
      className="border-line bg-surface flex flex-wrap items-end gap-4 rounded-[18px] border p-4 sm:px-5"
    >
      <input type="hidden" name="aba" value={tab} />
      {fields.map((field) => (
        <div key={field.name} className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Select id={field.name} name={field.name} defaultValue={field.value ?? ""}>
            <option value="">Todas</option>
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      ))}
      <button type="submit" className={buttonVariants({ className: "min-h-12" })}>
        Filtrar
      </button>
    </form>
  );
}

function Priorities({ report }: { report: RoundReport }) {
  const { items, total } = report.priorities;
  return (
    <section className={card}>
      <h3 className={cardTitle}>Por onde começar</h3>
      {items.length === 0 ? (
        <p className="text-muted mt-2">{NO_PRIORITIES}</p>
      ) : (
        <>
          <p className="text-muted mt-1 max-w-3xl text-sm">
            {total === 1
              ? "Uma questão pede atenção. "
              : `${total} questões pedem atenção${total > items.length ? `, e estas são as ${items.length} primeiras` : ""}. `}
            {PRIORITIES_RULE}
          </p>
          <ol className="mt-4 flex flex-col gap-3">
            {items.map((item, index) => (
              <li key={item.questionId} className="bg-page flex gap-3 rounded-xl p-4">
                <span
                  aria-hidden="true"
                  className="bg-brand flex size-8 shrink-0 items-center justify-center rounded-full font-bold text-white"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{item.text}</p>
                  <p className="text-muted mt-0.5 text-sm">{constructLabel(item.section)}</p>
                  {item.reasons.map((reason) => (
                    <p key={reason} className="mt-1.5">
                      {reason}
                    </p>
                  ))}
                  <Link
                    href={questionHref(report.id, item.questionId, report.filters)}
                    className="text-primary mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline"
                  >
                    Ver interpretação e sugestões
                    <span className="sr-only"> de: {item.text}</span>
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Exports({ report }: { report: RoundReport }) {
  const base = `/rodadas/${report.id}/exportar`;
  const files = [
    {
      name: "CSV de estatísticas",
      href: `${base}/estatisticas.csv${filtersQuery(report.filters)}`,
      text: "As seis métricas de cada questão e construto. Respeita os filtros da tela.",
    },
    {
      name: "CSV de respostas",
      href: `${base}/respostas.csv`,
      text: "Uma linha por professor, com nome, e-mail e todas as respostas.",
    },
    {
      name: "CSV para pesquisa",
      href: `${base}/pesquisa.csv`,
      text: "Sem nome, e-mail, data nem comentários, pronto para JASP, SPSS ou R. Em grupos pequenos, a área e a etapa ainda podem indicar quem respondeu.",
    },
    {
      name: "Dicionário dos códigos",
      href: `${base}/dicionario.csv`,
      text: "O que significa cada coluna do arquivo para pesquisa, como PK1.",
    },
  ];
  return (
    <section id="arquivos" className={card}>
      <h3 className={cardTitle}>Outros arquivos</h3>
      <ul className="mt-2">
        {files.map((file) => (
          <li
            key={file.name}
            className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b py-3 last:border-b-0 last:pb-0"
          >
            <p className="text-muted min-w-0 flex-[1_1_280px] text-sm">{file.text}</p>
            {/* Arquivos gerados no servidor: o Link do Next tentaria tratá-los como páginas. No CSV, o
                download é explícito porque o WebKit no Linux não o iniciava só pelo cabeçalho. */}
            <a href={file.href} download className={buttonVariants({ variant: "outline" })}>
              {file.name}
            </a>
          </li>
        ))}
      </ul>
      <p className="bg-page mt-4 rounded-xl p-4 text-sm">
        O aceite dos professores trata do uso das respostas pela escola. Antes de usar os dados em
        uma pesquisa, confira se é preciso outra autorização.
      </p>
    </section>
  );
}

function Summary({ report }: { report: RoundReport }) {
  const constructs = report.sections.filter((section) => section.kind === "CONSTRUCT");
  const questionsHref = roundTabHref(report.id, "questoes", report.filters);
  return (
    <>
      <Priorities report={report} />

      <section className={card}>
        <h3 className={cardTitle}>Dimensões do TPACK</h3>
        <p className="text-muted mt-1 text-sm">
          Nota média de cada construto, na escala de 1 a 5. Médias abaixo de 3,5 aparecem em
          laranja. O significado de cada sigla está no{" "}
          <Link href="/guia" className="text-primary font-semibold underline">
            guia
          </Link>
          .
        </p>
        <ul className="mt-5 flex flex-col gap-4">
          {constructs.map((section) => (
            <li key={section.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">{constructLabel(section)}</span>
                <LowMeanTag value={section.construct?.mean ?? null} />
              </div>
              <div className="mt-1.5">
                <MeanBar value={section.construct?.mean ?? null} label={section.title} />
              </div>
              {constructSuggestion(section) && (
                <Link
                  href={`${questionsHref}#construto-${section.key}` as Route}
                  className="text-primary inline-flex min-h-11 items-center text-sm font-semibold underline"
                >
                  Ver sugestão
                  <span className="sr-only"> para {constructLabel(section)}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
        {report.summary.length > 0 && (
          <ul className="bg-page mt-5 flex flex-col gap-1 rounded-xl p-4 text-sm">
            {report.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </section>

      {(report.byArea || report.byStage) && (
        <section className={card}>
          <h3 className={cardTitle}>Grupos lado a lado</h3>
          <p className="text-muted mt-1 text-sm">
            Nota média de cada grupo, por construto. As abaixo de 3,5 têm fundo laranja. Em grupos
            com poucas respostas, cada uma pesa muito.
          </p>
          <div className="mt-4 flex flex-col gap-6">
            {report.byArea && <GroupComparisonTable comparison={report.byArea} heading="Área" />}
            {report.byStage && <GroupComparisonTable comparison={report.byStage} heading="Etapa" />}
          </div>
        </section>
      )}

      <section className={card}>
        <h3 className={cardTitle}>Comentários</h3>
        {report.comments.length === 0 ? (
          <p className="text-muted mt-2">Nenhum comentário.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {report.comments.map((comment, index) => (
              <li
                key={index}
                className="bg-page rounded-xl p-4 leading-relaxed wrap-break-word whitespace-pre-line"
              >
                {comment}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Questions({ report, openQuestion }: { report: RoundReport; openQuestion: string | null }) {
  const hasSuggestions = report.sections.some(constructSuggestion);
  return (
    <>
      <nav aria-label="Dimensões" className="flex flex-wrap gap-2">
        {report.sections.map((section) => (
          <a
            key={section.id}
            href={`#construto-${section.key}`}
            className="border-line-strong bg-surface hover:bg-primary-soft flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
          >
            <span aria-hidden="true">{section.key}</span>
            <span className="sr-only">{section.title}</span>
          </a>
        ))}
      </nav>
      {report.sections.map((section) => (
        <SectionDetail key={section.id} section={section} openQuestion={openQuestion} />
      ))}
      {hasSuggestions && (
        <p className="text-muted text-sm">
          {CONSTRUCT_SUGGESTION_SOURCE}{" "}
          <Link href="/guia#sugestoes" className="text-primary font-semibold underline">
            Abrir o guia
          </Link>
        </p>
      )}
    </>
  );
}

interface RoundReportViewProps {
  report: RoundReport;
  tab: Exclude<RoundTab, "professores">;
  openQuestion?: string | null;
}

export function RoundReportView({ report, tab, openQuestion = null }: RoundReportViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[28px] leading-tight">
          {tab === "resumo" ? "Resultados" : "Resultados por questão"}
        </h2>
        {report.answered > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              href={`${roundTabHref(report.id, "resumo", report.filters)}#arquivos` as Route}
              className="text-primary inline-flex min-h-11 items-center font-semibold underline"
            >
              Outros arquivos
            </Link>
            <a
              href={`/rodadas/${report.id}/exportar/relatorio.pdf${filtersQuery(report.filters)}`}
              className={buttonVariants({ variant: "outline" })}
            >
              Exportar PDF
            </a>
          </div>
        )}
      </div>

      {report.effectiveStatus === "OPEN" && report.answered > 0 && (
        <Alert variant="warning">
          Resultado parcial: a rodada está aberta, e os números podem mudar a cada nova resposta.
        </Alert>
      )}

      {report.answered === 0 ? (
        <section className={card}>
          <p className="text-muted">
            Ainda não há respostas. Os resultados aparecem assim que o primeiro professor enviar.
          </p>
        </section>
      ) : (
        <>
          <Filters report={report} tab={tab} />

          <p className="text-muted" role="status">
            Calculado sobre{" "}
            <strong className="text-ink">
              {report.filteredCount === 1 ? "1 resposta" : `${report.filteredCount} respostas`}
            </strong>
            {report.filteredCount < report.answered && ` de ${report.answered}`}.
            {report.filteredCount > 0 &&
              report.filteredCount < 5 &&
              " Com poucas respostas, cada uma pesa muito no resultado."}
          </p>

          {report.filteredCount === 0 ? (
            <section className={card}>
              <p className="text-muted">Nenhuma resposta com este filtro.</p>
            </section>
          ) : tab === "resumo" ? (
            <Summary report={report} />
          ) : (
            <Questions report={report} openQuestion={openQuestion} />
          )}

          {tab === "resumo" && <Exports report={report} />}
        </>
      )}

      <Link href="/rodadas/comparar" className="text-primary self-start font-semibold underline">
        Comparar com outras rodadas
      </Link>
    </div>
  );
}
