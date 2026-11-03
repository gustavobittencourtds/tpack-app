import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface grid min-h-dvh md:grid-cols-2">
      <aside
        aria-label="Sobre o TPACK"
        className="bg-brand flex flex-col justify-between gap-10 p-6 text-white md:p-12"
      >
        <Logo />
        <div className="hidden md:block">
          <p className="font-display max-w-xl text-5xl leading-[1.05] font-bold tracking-tight text-balance">
            Conheça as competências da sua equipe e decida com dados.
          </p>
          <p className="text-brand-muted mt-6 max-w-md text-lg">
            Sete dimensões do conhecimento docente, avaliadas com o questionário TPACK.xs.
          </p>
        </div>
      </aside>
      <main id="conteudo" className="flex items-center justify-center px-4 py-10 md:px-6">
        <div className="w-full max-w-100">{children}</div>
      </main>
    </div>
  );
}
