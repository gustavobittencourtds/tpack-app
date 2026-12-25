import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { CONSTRUCT_DESCRIPTIONS, constructLabel } from "./constructs";
import { filtersQuery } from "./filters";
import { LowMeanTag, MeanBar } from "./mean-bar";
import type { RoundReport, SectionResult } from "./service";
import { formatNumber } from "./statistics";

function SectionDetail({ section }: { section: SectionResult }) {
  return (
    <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-display text-xl font-bold tracking-tight">{constructLabel(section)}</h3>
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
      <ul className="mt-3 flex flex-col gap-2">
        {section.questions.map((question) => (
          <li key={question.id}>
            <details className="group border-line rounded-xl border">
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

export function RoundReportView({ report }: { report: RoundReport }) {
  const query = filtersQuery(report.filters);
  const exportHref = (file: string) => `/rodadas/${report.id}/exportar/${file}${query}` as Route;
  const constructs = report.sections.filter((section) => section.kind === "CONSTRUCT");
  const complementary = report.sections.filter((section) => section.kind === "COMPLEMENTARY");
  const hasFilters =
    report.filters.areaOptions.length > 0 || report.filters.stageOptions.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[28px] leading-tight">Resultados</h2>
        {report.answered > 0 && (
          <div className="flex flex-wrap gap-2">
            {/* Arquivos gerados no servidor: o Link do Next tentaria tratá-los como páginas. No CSV, o
                download é explícito porque o WebKit no Linux não o iniciava só pelo cabeçalho. */}
            <a
              href={exportHref("relatorio.pdf")}
              className={buttonVariants({ variant: "outline" })}
            >
              Exportar PDF
            </a>
            <a
              href={exportHref("estatisticas.csv")}
              download
              className={buttonVariants({ variant: "outline" })}
            >
              CSV de estatísticas
            </a>
            <a
              href={`/rodadas/${report.id}/exportar/respostas.csv`}
              download
              className={buttonVariants({ variant: "outline" })}
            >
              CSV de respostas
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
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <p className="text-muted">
            Ainda não há respostas. Os resultados aparecem assim que o primeiro professor enviar.
          </p>
        </section>
      ) : (
        <>
          {hasFilters && (
            <form
              aria-label="Filtros"
              className="border-line bg-surface flex flex-wrap items-end gap-4 rounded-[18px] border p-4 sm:px-5"
            >
              {report.filters.areaOptions.length > 0 && (
                <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
                  <Label htmlFor="area">Área</Label>
                  <Select id="area" name="area" defaultValue={report.filters.area ?? ""}>
                    <option value="">Todas</option>
                    {report.filters.areaOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              {report.filters.stageOptions.length > 0 && (
                <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
                  <Label htmlFor="etapa">Etapa</Label>
                  <Select id="etapa" name="etapa" defaultValue={report.filters.stage ?? ""}>
                    <option value="">Todas</option>
                    {report.filters.stageOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <button type="submit" className={buttonVariants({ className: "min-h-12" })}>
                Filtrar
              </button>
            </form>
          )}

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
            <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
              <p className="text-muted">Nenhuma resposta com este filtro.</p>
            </section>
          ) : (
            <>
              <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
                <h3 className="font-display text-xl font-bold tracking-tight">
                  Dimensões do TPACK
                </h3>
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

              {constructs.map((section) => (
                <SectionDetail key={section.id} section={section} />
              ))}

              {complementary.map((section) => (
                <SectionDetail key={section.id} section={section} />
              ))}

              <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
                <h3 className="font-display text-xl font-bold tracking-tight">Comentários</h3>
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
          )}
        </>
      )}

      <Link href="/rodadas/comparar" className="text-primary self-start font-semibold underline">
        Comparar com outras rodadas
      </Link>
    </div>
  );
}
