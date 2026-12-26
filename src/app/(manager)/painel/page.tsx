import type { Metadata, Route } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { roundTabHref } from "@/modules/rounds/tabs";
import { cn } from "@/lib/utils";
import { getDashboard } from "@/modules/dashboard/service";

export const metadata: Metadata = { title: "Painel" };

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-[18px] p-5",
        highlight ? "bg-brand text-white" : "border-line bg-surface border",
      )}
    >
      <dt className={cn("text-[15px]", highlight ? "text-brand-muted" : "text-muted")}>{label}</dt>
      <dd className="font-display mt-2 text-[44px] leading-none font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div aria-hidden="true" className="bg-track h-3 rounded-md">
      <div className="bg-chart-high h-3 rounded-md" style={{ width: `${percent}%` }} />
    </div>
  );
}

export default async function DashboardPage() {
  const manager = await requireManager();
  const dashboard = await getDashboard(manager.schoolId);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-muted text-sm">Olá, {manager.userName}</p>
          <h1 className="mt-1 text-[44px] leading-[1.05]">Painel</h1>
        </div>
        <Link href="/rodadas/nova" className={buttonVariants()}>
          Nova rodada
        </Link>
      </header>

      {dashboard.teacherCount === 0 ? (
        <section className="border-line bg-surface flex flex-col items-start gap-3 rounded-[18px] border p-6">
          <h2 className="text-2xl">Comece pelos professores</h2>
          <p className="text-muted">
            Cadastre os professores, um a um ou por planilha, e depois envie a primeira rodada.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/professores/novo" className={buttonVariants()}>
              Adicionar professor
            </Link>
            <Link href="/professores/importar" className={buttonVariants({ variant: "outline" })}>
              Importar CSV
            </Link>
          </div>
        </section>
      ) : !dashboard.hasRounds ? (
        <section className="border-line bg-surface flex flex-col items-start gap-3 rounded-[18px] border p-6">
          <h2 className="text-2xl">Envie a primeira rodada</h2>
          <p className="text-muted">
            {dashboard.teacherCount === 1
              ? "1 professor cadastrado."
              : `${dashboard.teacherCount} professores cadastrados.`}{" "}
            Escolha quem responde e a data de encerramento.
          </p>
          <Link href="/rodadas/nova" className={buttonVariants()}>
            Nova rodada
          </Link>
        </section>
      ) : (
        <>
          <dl aria-label="Resumo" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat
              label="Taxa de resposta atual"
              value={dashboard.responseRate === null ? "–" : `${dashboard.responseRate}%`}
              highlight
            />
            <Stat label="Rodadas abertas" value={String(dashboard.openCount)} />
            <Stat label="Respostas pendentes" value={String(dashboard.pendingResponses)} />
            <Stat label="Falhas de envio" value={String(dashboard.failedEmails)} />
          </dl>

          <div className="flex flex-wrap items-start gap-6">
            <section className="border-line bg-surface min-w-0 flex-[2_1_440px] rounded-[18px] border p-5 sm:p-6">
              <h2 className="text-2xl">Rodadas abertas</h2>
              {dashboard.openRounds.length === 0 ? (
                <p className="text-muted mt-3">Nenhuma rodada aberta no momento.</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-5">
                  {dashboard.openRounds.map((round) => (
                    <li key={round.id}>
                      <Link href={`/rodadas/${round.id}` as Route} className="group block">
                        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                          <span className="font-semibold group-hover:underline">{round.label}</span>
                          <span className="text-muted text-sm">
                            {round.daysLeft === 0
                              ? "Encerra hoje"
                              : round.daysLeft === 1
                                ? "Encerra amanhã"
                                : `Encerra em ${round.daysLeft} dias`}
                          </span>
                        </div>
                        <div className="mt-2">
                          <ProgressBar percent={round.responseRate} />
                        </div>
                        <p className="text-muted mt-1.5 text-sm">
                          {round.answered} de {round.invited} responderam ({round.responseRate}%)
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="border-line bg-surface min-w-0 flex-[1_1_280px] rounded-[18px] border p-5 sm:p-6">
              <h2 className="text-2xl">Precisa de atenção</h2>
              {dashboard.attention.length === 0 && dashboard.pendingEmails === 0 ? (
                <p className="text-muted mt-3">Nada pendente.</p>
              ) : (
                <ul className="mt-2">
                  {dashboard.pendingEmails > 0 && (
                    <li className="border-line border-b py-3 last:border-b-0">
                      <p className="font-medium">
                        {dashboard.pendingEmails === 1
                          ? "1 e-mail aguarda envio"
                          : `${dashboard.pendingEmails} e-mails aguardam envio`}
                      </p>
                      <p className="text-muted text-sm">Abra a rodada para continuar o envio.</p>
                    </li>
                  )}
                  {dashboard.attention.map((item) => (
                    <li
                      key={`${item.roundId}-${item.kind}`}
                      className="border-line flex gap-2.5 border-b py-3 last:border-b-0"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 size-2.5 shrink-0 rounded-full",
                          item.kind === "failed" ? "bg-signal" : "bg-chart-low",
                        )}
                      />
                      <div>
                        <p className="font-medium">{item.text}</p>
                        <Link
                          href={roundTabHref(item.roundId, "professores")}
                          className="text-primary inline-flex min-h-11 items-center text-sm font-semibold underline"
                        >
                          {item.kind === "failed" ? "Revisar e reenviar" : "Abrir a rodada"}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {dashboard.recentClosed.length > 0 && (
            <section className="border-line bg-surface rounded-[18px] border p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-2xl">Últimas rodadas encerradas</h2>
                <Link href="/rodadas/comparar" className="text-primary font-semibold underline">
                  Comparar rodadas
                </Link>
              </div>
              <ul className="mt-3">
                {dashboard.recentClosed.map((round) => (
                  <li key={round.id} className="border-line border-t py-3 first:border-t-0">
                    <Link
                      href={`/rodadas/${round.id}` as Route}
                      className="flex flex-wrap justify-between gap-x-4 gap-y-1"
                    >
                      <span className="font-medium underline-offset-2 hover:underline">
                        {round.label}
                      </span>
                      <span className="text-muted tabular-nums">
                        {round.answered} de {round.invited} ({round.responseRate}%)
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
