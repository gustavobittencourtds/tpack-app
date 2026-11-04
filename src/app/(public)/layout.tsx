import Link from "next/link";
import type { ReactNode } from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { getSignedInHomePath } from "@/lib/auth/guards";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const homePath = await getSignedInHomePath();

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader homePath={homePath} />
      <main id="conteudo" className="flex-1">
        {children}
      </main>
      <footer className="border-line text-muted border-t text-sm">
        <div className="mx-auto flex max-w-310 flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-6">
          <p>
            Desenvolvido a partir de um trabalho de conclusão de curso do IFRS, Campus Porto Alegre.
          </p>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5">
            <Link href="/guia" className="flex min-h-11 items-center hover:underline">
              O modelo TPACK
            </Link>
            <Link
              href={homePath ?? "/entrar"}
              className="flex min-h-11 items-center hover:underline"
            >
              {homePath ? "Minha área" : "Entrar"}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
