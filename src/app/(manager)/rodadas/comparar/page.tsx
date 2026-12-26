import type { Metadata, Route } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { requireManager } from "@/lib/auth/guards";
import { constructLabel } from "@/modules/reports/constructs";
import { Evolution } from "@/modules/reports/evolution";
import { MeanBar } from "@/modules/reports/mean-bar";
import { compareRounds, listComparableRounds } from "@/modules/reports/service";
import { differenceLabel } from "@/modules/reports/statistics";

export const metadata: Metadata = { title: "Comparar rodadas" };

interface ComparePageProps {
  searchParams: Promise<{
    r?: string | string[];
    mesmos?: string | string[];
    construto?: string | string[];
  }>;
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const manager = await requireManager();
  const { r, mesmos, construto } = await searchParams;
  const selected = [r ?? []].flat().slice(0, 6);
  const sameTeachers = mesmos === "1";

  const available = await listComparableRounds(manager.schoolId);
  const comparison =
    selected.length >= 2 ? await compareRounds(manager.schoolId, selected, { sameTeachers }) : null;
  const isReady = comparison && comparison.rounds.length >= 2;
  const hasResults = isReady && !(sameTeachers && comparison.commonTeachers === 0);
  // Sem escolha, começa pelo construto que reúne os outros.
  const construct =
    comparison?.constructs.find(({ key }) => key === construto) ?? comparison?.constructs.at(-1);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/rodadas" className="text-primary text-sm font-semibold underline">
          Voltar para rodadas
        </Link>
        <h1 className="mt-3 text-[clamp(2rem,5vw,2.75rem)] leading-[1.05]">Comparar rodadas</h1>
        <p className="text-muted mt-2 max-w-2xl">
          Veja as notas de cada construto lado a lado. Quando os grupos mudam de uma rodada para
          outra, compare só quem respondeu a todas: assim, a diferença vem das respostas, e não da
          troca de pessoas.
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
          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name="mesmos"
              value="1"
              defaultChecked={sameTeachers}
              className="accent-primary size-5 shrink-0"
            />
            Contar só quem respondeu a todas as rodadas escolhidas
          </label>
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

      {isReady && !hasResults && (
        <p className="text-muted" role="status">
          Nenhum professor respondeu a todas as rodadas escolhidas. Desmarque a opção para comparar
          os grupos inteiros.
        </p>
      )}

      {hasResults && !sameTeachers && !comparison.hasSameGroup && (
        <Alert variant="warning">
          {comparison.commonTeachers === 0
            ? "Nenhum professor respondeu a todas estas rodadas."
            : comparison.commonTeachers === 1
              ? "Só 1 professor respondeu a todas estas rodadas."
              : `Só ${comparison.commonTeachers} professores responderam a todas estas rodadas.`}{" "}
          Parte da diferença pode vir da troca de pessoas.
        </Alert>
      )}

      {hasResults && (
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
            {comparison.constructs.map((item) => (
              <li key={item.key}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="font-sans text-base font-semibold tracking-normal">
                    {constructLabel(item)}
                  </h3>
                  <span className="font-semibold tabular-nums">
                    {item.difference !== null && differenceLabel(item.difference)}
                  </span>
                </div>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {comparison.rounds.map((round, index) => (
                    <li
                      key={round.id}
                      className="grid grid-cols-[auto_1fr] items-center gap-3 sm:grid-cols-[minmax(0,14rem)_1fr]"
                    >
                      <span className="text-muted text-sm sm:hidden">{round.shortLabel}</span>
                      <span className="text-muted truncate text-sm max-sm:hidden">
                        {round.label}
                      </span>
                      <MeanBar
                        value={item.values[index] ?? null}
                        label={`${item.title}, ${round.label}`}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasResults && construct && comparison.commonTeachers > 0 && (
        <section id="evolucao" className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <h2 className="text-2xl">Evolução de cada professor</h2>
          <p className="text-muted mt-1 text-sm">
            A nota de quem respondeu a todas as rodadas escolhidas, em um construto por vez.
          </p>
          <form action="#evolucao" className="mt-4 flex flex-wrap items-end gap-3">
            {comparison.rounds.map((round) => (
              <input key={round.id} type="hidden" name="r" value={round.id} />
            ))}
            {sameTeachers && <input type="hidden" name="mesmos" value="1" />}
            <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1.5">
              <Label htmlFor="construto">Construto</Label>
              <Select id="construto" name="construto" defaultValue={construct.key}>
                {comparison.constructs.map((item) => (
                  <option key={item.key} value={item.key}>
                    {constructLabel(item)}
                  </option>
                ))}
              </Select>
            </div>
            <button
              type="submit"
              className={buttonVariants({ variant: "outline", className: "min-h-12" })}
            >
              Mostrar
            </button>
          </form>
          <div className="mt-6">
            <Evolution
              rounds={comparison.rounds.map(({ label }) => label)}
              rows={(comparison.evolution[construct.key] ?? []).map(({ id, name, values }) => ({
                key: id,
                label: name,
                href: `/professores/${id}` as Route,
                values,
              }))}
            />
          </div>
        </section>
      )}
    </div>
  );
}
