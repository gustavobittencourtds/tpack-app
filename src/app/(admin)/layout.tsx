import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin();

  return (
    <div className="min-h-dvh">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-270 flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
          <Logo />
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-1 font-medium">
            <Link href="/admin" className="flex min-h-11 items-center px-3">
              Solicitações
            </Link>
            <Link href="/admin/conta" className="flex min-h-11 items-center px-3">
              Minha conta
            </Link>
            <SignOutButton className="hover:bg-white/10" />
          </nav>
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-270 px-4 py-10">
        {children}
      </main>
    </div>
  );
}
