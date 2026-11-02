import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export const metadata: Metadata = { title: "Administração", robots: { index: false } };

export default async function AdminPage() {
  await requirePlatformAdmin();

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-8 px-4 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <SignOutButton />
      </header>
      <h1 className="text-3xl">Administração</h1>
      <p className="text-muted">Nenhuma solicitação de acesso pendente.</p>
    </main>
  );
}
