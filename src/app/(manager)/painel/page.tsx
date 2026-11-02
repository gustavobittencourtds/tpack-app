import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Painel" };

export default async function DashboardPage() {
  const manager = await requireManager();

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-3xl">Painel</h1>
      <p className="text-muted">Olá, {manager.userName}. Sua escola ainda não tem rodadas.</p>
    </div>
  );
}
