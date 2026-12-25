import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface grid min-h-dvh md:grid-cols-2">
      <aside aria-label="Sobre o TPACK" className="bg-brand text-white">
        {/* Acompanha a rolagem: o texto fica à vista mesmo ao lado de um formulário longo. */}
        <div className="flex flex-col gap-10 p-6 md:sticky md:top-0 md:min-h-dvh md:p-12">
          <Logo />
          <div className="my-auto hidden md:block">
            <p className="font-display max-w-xl text-4xl leading-[1.05] font-bold tracking-tight text-balance lg:text-5xl">
              Conheça as competências da sua equipe e decida com dados.
            </p>
            <p className="text-brand-muted mt-6 max-w-md text-lg">
              Sete dimensões do conhecimento docente, avaliadas com o questionário TPACK.xs.
            </p>
          </div>
        </div>
      </aside>
      <main id="conteudo" className="flex items-center justify-center px-4 py-10 md:px-6">
        <div className="w-full max-w-100">{children}</div>
      </main>
    </div>
  );
}
