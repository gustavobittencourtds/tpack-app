import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-line border-b">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Logo />
          <Link href="/entrar" className={buttonVariants({ variant: "outline" })}>
            Entrar
          </Link>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-line text-muted border-t text-sm">
        <div className="mx-auto max-w-5xl px-4 py-6">
          Desenvolvido a partir de um trabalho de conclusão de curso do IFRS, Campus Porto Alegre.
        </div>
      </footer>
    </div>
  );
}
