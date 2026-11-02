import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireManager } from "@/lib/auth/guards";
import { listRounds } from "@/modules/rounds/service";

export const metadata: Metadata = { title: "Painel" };

export default async function DashboardPage() {
  const manager = await requireManager();
  const rounds = await listRounds(manager.schoolId);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Painel</h1>
      <section className="border-line bg-surface flex flex-col items-start gap-4 rounded-[18px] border p-6">
        <div>
          <h2 className="text-2xl">Olá, {manager.userName}</h2>
          <p className="text-muted mt-2">
            {rounds.length === 0
              ? "Sua escola ainda não tem rodadas."
              : rounds.length === 1
                ? "Sua escola tem 1 rodada."
                : `Sua escola tem ${rounds.length} rodadas.`}
          </p>
        </div>
        <Link href="/rodadas" className={buttonVariants()}>
          Ver rodadas
        </Link>
      </section>
    </div>
  );
}
