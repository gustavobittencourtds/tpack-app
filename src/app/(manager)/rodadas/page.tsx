import type { Metadata, Route } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ROUND_STATUS_LABELS } from "@/modules/rounds/labels";
import { listRounds } from "@/modules/rounds/service";
import { roundLabel } from "@/modules/rounds/status";

export const metadata: Metadata = { title: "Rodadas" };

const NOTICES: Record<string, string> = {
  rascunho: "Rascunho salvo. Nenhum e-mail foi enviado.",
  "rascunho-excluido": "Rascunho excluído.",
};

const STATUS_STYLES = {
  DRAFT: "bg-page",
  OPEN: "bg-primary-soft text-primary",
  CLOSED: "bg-track",
};

interface RoundsPageProps {
  searchParams: Promise<{ aviso?: string | string[] }>;
}

export default async function RoundsPage({ searchParams }: RoundsPageProps) {
  const manager = await requireManager();

  const { aviso } = await searchParams;
  const notice = typeof aviso === "string" ? NOTICES[aviso] : undefined;
  const rounds = await listRounds(manager.schoolId);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[44px] leading-[1.05]">Rodadas</h1>
        <div className="flex flex-wrap gap-2">
          {rounds.filter((round) => round.answered > 0).length >= 2 && (
            <Link href="/rodadas/comparar" className={buttonVariants({ variant: "outline" })}>
              Comparar rodadas
            </Link>
          )}
          <Link href="/rodadas/nova" className={buttonVariants()}>
            Nova rodada
          </Link>
        </div>
      </header>

      {notice && (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      )}

      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        {rounds.length === 0 ? (
          <p className="text-muted">
            Nenhuma rodada ainda. Crie a primeira para enviar o questionário.
          </p>
        ) : (
          <ul>
            {rounds.map((round) => (
              <li key={round.id} className="border-line border-t py-4 first:border-t-0 first:pt-0">
                <Link
                  href={
                    (round.effectiveStatus === "DRAFT"
                      ? `/rodadas/${round.id}/editar`
                      : `/rodadas/${round.id}`) as Route
                  }
                  className="block"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <h2 className="font-sans text-[17px] font-semibold tracking-normal underline-offset-2 hover:underline">
                      {roundLabel(round)}
                    </h2>
                    <span
                      className={cn(
                        "rounded-full px-3 py-1 text-sm font-medium",
                        STATUS_STYLES[round.effectiveStatus],
                      )}
                    >
                      {ROUND_STATUS_LABELS[round.effectiveStatus]}
                    </span>
                  </div>
                  {round.effectiveStatus === "DRAFT" ? (
                    <p className="text-muted mt-1.5 text-sm">
                      {round.invited === 1
                        ? "1 professor selecionado"
                        : `${round.invited} professores selecionados`}
                    </p>
                  ) : (
                    <>
                      <div className="bg-track mt-3 h-3 rounded-md">
                        <div
                          className="bg-chart-high h-3 rounded-md"
                          style={{ width: `${round.responseRate}%` }}
                        />
                      </div>
                      <p className="text-muted mt-2 text-sm">
                        {round.answered} de {round.invited} responderam ({round.responseRate}%) ·{" "}
                        {round.effectiveStatus === "OPEN" ? "encerra em" : "prazo até"}{" "}
                        {formatDate(round.closesAt)}
                      </p>
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
