import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Painel" };

export default async function DashboardPage() {
  const manager = await requireManager();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Painel</h1>
      <section className="border-line bg-surface rounded-[18px] border p-6">
        <h2 className="text-2xl">Olá, {manager.userName}</h2>
        <p className="text-muted mt-2">Sua escola ainda não tem rodadas.</p>
      </section>
    </div>
  );
}
