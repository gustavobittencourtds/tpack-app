import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export const metadata: Metadata = { title: "Administração", robots: { index: false } };

export default async function AdminPage() {
  await requirePlatformAdmin();

  return (
    <div className="min-h-dvh">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-270 items-center justify-between gap-4 p-4">
          <Logo />
          <SignOutButton className="hover:bg-white/10" />
        </div>
      </header>
      <main className="mx-auto flex max-w-270 flex-col gap-8 px-4 py-10">
        <h1 className="text-[44px] leading-[1.05]">Administração</h1>
        <section className="border-line bg-surface rounded-[18px] border p-6">
          <h2 className="text-2xl">Solicitações de acesso</h2>
          <p className="text-muted mt-2">Nenhuma solicitação pendente.</p>
        </section>
      </main>
    </div>
  );
}
