import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

const previewDimensions = [
  { name: "Conhecimento em tecnologia", value: "3,76", width: "w-[69%]", color: "bg-chart-high" },
  { name: "Conhecimento de conteúdo", value: "3,76", width: "w-[69%]", color: "bg-chart-high" },
  { name: "Conhecimento pedagógico", value: "3,43", width: "w-[61%]", color: "bg-chart-low" },
];

const features = [
  {
    title: "Escala de 1 a 5, com intervalo de 0,1",
    description: "Mais detalhe nas respostas do que uma escala inteira.",
  },
  {
    title: "Estatísticas automáticas",
    description:
      "Média, desvio padrão, mediana, moda, amplitude e coeficiente de variação, com a explicação de cada uma.",
  },
  {
    title: "Interpretação e sugestões",
    description: "Cada resultado vem com uma leitura e uma sugestão prática para a escola.",
  },
  {
    title: "Rodadas e histórico",
    description: "Veja quem respondeu em cada aplicação e a evolução de cada professor.",
  },
];

const steps = [
  { title: "Cadastre os professores", description: "Um a um ou por planilha CSV." },
  { title: "Envie a rodada", description: "Cada professor recebe um link exclusivo por e-mail." },
  { title: "Analise os resultados", description: "O relatório é atualizado a cada resposta." },
];

export default function HomePage() {
  return (
    <>
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-310 flex-wrap items-center justify-between gap-4 p-6">
          <Logo />
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-2 font-medium">
            <Link href="/guia" className="flex min-h-11 items-center px-3.5">
              O modelo TPACK
            </Link>
            <a href="#como-funciona" className="flex min-h-11 items-center px-3.5">
              Como funciona
            </a>
            <Link href="/entrar" className={buttonVariants({ variant: "onBrand" })}>
              Entrar
            </Link>
          </nav>
        </div>
      </header>
      <main id="conteudo">
        <section className="bg-brand text-white">
          <div className="mx-auto flex max-w-310 flex-wrap items-end gap-14 px-6 pt-10 md:pt-14">
            <div className="min-w-0 flex-[1_1_520px] md:pb-18">
              <p className="text-brand-accent mb-5 font-semibold">
                Questionário TPACK.xs para escolas
              </p>
              <h1 className="text-[clamp(2.75rem,6vw,5rem)] leading-none">
                Da aplicação à análise, em um só lugar.
              </h1>
              <p className="text-brand-muted mt-7 max-w-xl text-xl leading-normal">
                Envie o questionário por e-mail, acompanhe as respostas e receba estatísticas,
                interpretações e sugestões geradas automaticamente.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link
                  href="/cadastro"
                  className={buttonVariants({ variant: "onBrand", size: "lg" })}
                >
                  Solicitar acesso
                </Link>
                <a
                  href="#como-funciona"
                  className={buttonVariants({ variant: "onBrandOutline", size: "lg" })}
                >
                  Ver como funciona
                </a>
              </div>
            </div>
            <div className="bg-surface text-ink min-w-0 flex-[1_1_460px] rounded-t-[20px] px-7 pt-7 pb-9">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[22px]">Rodada 6</h2>
                <span className="text-muted text-[13px]">Dados de exemplo</span>
              </div>
              <div className="mt-6 flex flex-col gap-4.5">
                {previewDimensions.map((dimension) => (
                  <div key={dimension.name}>
                    <div className="flex justify-between gap-3 text-[15px] font-medium">
                      <span>{dimension.name}</span>
                      <span className="font-semibold tabular-nums">{dimension.value}</span>
                    </div>
                    <div className="bg-track mt-2 h-3 rounded-md">
                      <div className={`h-3 rounded-md ${dimension.width} ${dimension.color}`} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="bg-page mt-6 rounded-xl p-4 text-[15px] leading-normal">
                <strong className="font-semibold">Sugestão:</strong> considere oferecer treinamentos
                ou suporte para fortalecer essa prática entre os professores.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-310 px-6 pt-22">
          <h2 className="max-w-3xl text-[clamp(2rem,4vw,2.75rem)] leading-[1.1]">
            Tudo o que o questionário precisa, sem exportar planilhas.
          </h2>
          <div className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <div key={feature.title} className="border-ink border-t-2 pt-4.5">
                <h3 className="text-[19px] font-semibold">{feature.title}</h3>
                <p className="text-muted mt-2.5 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-310 scroll-mt-6 px-6 py-22">
          <div className="border-line bg-surface flex flex-wrap gap-10 rounded-[20px] border p-6 md:p-10">
            <h2 className="flex-[1_1_280px] text-4xl leading-[1.1]">Como funciona</h2>
            <ol className="grid flex-[2_1_520px] gap-8 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <div
                    aria-hidden="true"
                    className="font-display text-chart-high text-[40px] font-bold"
                  >
                    {index + 1}
                  </div>
                  <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
                  <p className="text-muted mt-2 leading-normal">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
    </>
  );
}
