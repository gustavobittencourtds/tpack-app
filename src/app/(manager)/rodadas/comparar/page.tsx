import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { constructLabel } from "@/modules/reports/constructs";
import { MeanBar } from "@/modules/reports/mean-bar";
import { compareRounds, listComparableRounds } from "@/modules/reports/service";
import { formatNumber } from "@/modules/reports/statistics";

export const metadata: Metadata = { title: "Comparar rodadas" };

interface ComparePageProps {
  searchParams: Promise<{ r?: string | string[] }>;
}

function differenceLabel(difference: number | null) {
  if (difference === null) return null;
  if (Math.abs(difference) < 0.005) return "Sem diferença";
  return `${difference > 0 ? "+" : "−"}${formatNumber(Math.abs(difference))}`;
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const manager = await requireManager();
  const { r } = await searchParams;
  const selected = [r ?? []].flat().slice(0, 6);

  const available = await listComparableRounds(manager.schoolId);
  const comparison = selected.length >= 2 ? await compareRounds(manager.schoolId, selected) : null;
  const isReady = comparison && comparison.rounds.length >= 2;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/rodadas" className="text-primary text-sm font-semibold underline">
          Voltar para rodadas
        </Link>
        <h1 className="mt-3 text-[clamp(2rem,5vw,2.75rem)] leading-[1.05]">Comparar rodadas</h1>
        <p className="text-muted mt-2 max-w-2xl">
          Escolha rodadas com o mesmo grupo de professores para ver a evolução. Rodadas com públicos
          diferentes não são diretamente comparáveis.
        </p>
      </header>

      {available.length < 2 ? (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <p className="text-muted">
            A comparação fica disponível quando houver pelo menos duas rodadas com respostas.
          </p>
        </section>
      ) : (
        <form className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <fieldset>
            <legend className="font-display text-xl font-bold tracking-tight">
              Rodadas para comparar
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {available.map((round) => (
                <label
                  key={round.id}
                  className="border-line-strong has-checked:border-primary has-checked:bg-primary-soft flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4"
                >
                  <input
                    type="checkbox"
                    name="r"
                    value={round.id}
                    defaultChecked={selected.includes(round.id)}
                    className="accent-primary size-4"
                  />
                  {round.label}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={buttonVariants({ className: "mt-4" })}>
            Comparar
          </button>
        </form>
      )}

      {selected.length > 0 && !isReady && available.length >= 2 && (
        <p className="text-muted" role="status">
          Escolha pelo menos duas rodadas.
        </p>
      )}

      {isReady && comparison && (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <h2 className="text-2xl">Notas por construto</h2>
          <p className="text-muted mt-1 text-sm">
            {comparison.rounds
              .map(
                (round) =>
                  `${round.label}: ${round.respondents === 1 ? "1 resposta" : `${round.respondents} respostas`}`,
              )
              .join(" · ")}
            . A diferença é da última rodada para a primeira.
          </p>
          <ul className="mt-5 flex flex-col gap-6">
            {comparison.constructs.map((construct) => (
              <li key={construct.key}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="font-sans text-base font-semibold tracking-normal">
                    {constructLabel(construct)}
                  </h3>
                  <span className="font-semibold tabular-nums">
                    {differenceLabel(construct.difference)}
                  </span>
                </div>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {comparison.rounds.map((round, index) => (
                    <li
                      key={round.id}
                      className="grid grid-cols-[minmax(0,7rem)_1fr] items-center gap-3"
                    >
                      <span className="text-muted truncate text-sm">{round.label}</span>
                      <MeanBar
                        value={construct.values[index] ?? null}
                        label={`${construct.title}, ${round.label}`}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
