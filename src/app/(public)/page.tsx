import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const features = [
  {
    title: "Escala com intervalo de 0,1",
    description: "Os professores respondem de 1 a 5 com mais detalhe do que uma escala inteira.",
  },
  {
    title: "Estatísticas automáticas",
    description:
      "Média, desvio padrão, moda, mediana, amplitude e coeficiente de variação para cada questão, com a explicação de cada métrica.",
  },
  {
    title: "Interpretação e sugestões",
    description: "Cada resultado vem acompanhado de uma leitura e de uma sugestão prática.",
  },
  {
    title: "Rodadas e histórico",
    description:
      "Acompanhe quem respondeu em cada aplicação e a evolução de cada professor ao longo do tempo.",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-16 md:py-24">
      <section className="flex max-w-3xl flex-col items-start gap-6">
        <h1 className="text-4xl md:text-5xl">Da aplicação do TPACK.xs à análise, em um só lugar</h1>
        <p className="text-muted text-lg">
          Envie o questionário por e-mail, acompanhe as respostas e consulte relatórios gerados
          automaticamente para apoiar as decisões pedagógicas da sua escola.
        </p>
        <Link href="/entrar" className={buttonVariants({ size: "lg" })}>
          Acessar o sistema
        </Link>
      </section>
      <section aria-labelledby="diferenciais">
        <h2 id="diferenciais" className="text-2xl">
          O que o sistema oferece
        </h2>
        <dl className="divide-line border-line mt-6 divide-y border-y">
          {features.map((feature) => (
            <div key={feature.title} className="grid gap-1 py-5 md:grid-cols-3 md:gap-8">
              <dt className="font-medium">{feature.title}</dt>
              <dd className="text-muted md:col-span-2">{feature.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
