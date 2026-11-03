import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { CONSTRUCT_DESCRIPTIONS } from "@/modules/reports/constructs";

export const metadata: Metadata = {
  title: "O modelo TPACK",
  description:
    "O que é o modelo TPACK, como funciona o questionário TPACK.xs e como ler os resultados.",
};

const CONSTRUCTS = [
  ["TK", "Conhecimento tecnológico"],
  ["CK", "Conhecimento do conteúdo"],
  ["PK", "Conhecimento pedagógico"],
  ["PCK", "Conhecimento pedagógico do conteúdo"],
  ["TCK", "Conhecimento tecnológico do conteúdo"],
  ["TPK", "Conhecimento tecnológico pedagógico"],
  ["TPACK", "Conhecimento tecnológico pedagógico do conteúdo"],
] as const;

const METRICS = [
  ["Média", "O valor médio das respostas."],
  ["Desvio padrão", "O quanto as respostas variaram em torno da média."],
  ["Mediana", "A resposta do meio, quando todas são colocadas em ordem."],
  ["Moda", "A resposta mais comum. Quando há empate, todas aparecem."],
  ["Amplitude", "A diferença entre a menor e a maior resposta."],
  ["Coeficiente de variação", "A variação em relação à média, em porcentagem."],
] as const;

function TpackDiagram() {
  return (
    <svg
      viewBox="0 0 400 330"
      role="img"
      aria-labelledby="diagrama-titulo"
      className="mx-auto w-full max-w-md"
    >
      <title id="diagrama-titulo">
        Diagrama com três círculos sobrepostos: conhecimento tecnológico, pedagógico e do conteúdo.
        As sobreposições formam TPK, TCK, PCK e, no centro, o TPACK.
      </title>
      <circle
        cx="200"
        cy="118"
        r="105"
        className="fill-primary/10 stroke-primary"
        strokeWidth="2"
      />
      <circle
        cx="135"
        cy="225"
        r="105"
        className="fill-chart-low/10 stroke-chart-low"
        strokeWidth="2"
      />
      <circle cx="265" cy="225" r="105" className="fill-ink/5 stroke-ink" strokeWidth="2" />
      <g className="fill-ink font-sans" textAnchor="middle" fontWeight="700">
        <text x="200" y="62" fontSize="20">
          TK
        </text>
        <text x="88" y="272" fontSize="20">
          PK
        </text>
        <text x="312" y="272" fontSize="20">
          CK
        </text>
        <text x="146" y="160" fontSize="15">
          TPK
        </text>
        <text x="254" y="160" fontSize="15">
          TCK
        </text>
        <text x="200" y="288" fontSize="15">
          PCK
        </text>
        <text x="200" y="208" fontSize="17">
          TPACK
        </text>
      </g>
    </svg>
  );
}

export default function GuidePage() {
  return (
    <>
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-310 flex-wrap items-center justify-between gap-4 p-6">
          <Logo />
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-2 font-medium">
            <Link href="/" className="flex min-h-11 items-center px-3.5">
              Início
            </Link>
            <Link href="/entrar" className={buttonVariants({ variant: "onBrand" })}>
              Entrar
            </Link>
          </nav>
        </div>
        <div className="mx-auto max-w-310 px-6 pt-6 pb-14">
          <h1 className="max-w-3xl text-[clamp(2.5rem,5vw,4rem)] leading-[1.05]">
            O modelo TPACK e o questionário TPACK.xs
          </h1>
          <p className="text-brand-muted mt-5 max-w-2xl text-lg leading-relaxed">
            Um guia rápido para entender o que o questionário mede e como ler os resultados da sua
            escola.
          </p>
        </div>
      </header>

      <main id="conteudo" className="mx-auto flex max-w-310 flex-col gap-16 px-6 py-16">
        <section className="flex flex-wrap items-center gap-10">
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className="text-[clamp(1.75rem,3vw,2.25rem)] leading-tight">O que é o TPACK</h2>
            <p className="text-muted mt-4 leading-relaxed">
              O TPACK (Technological Pedagogical Content Knowledge) é um modelo teórico proposto por
              Mishra e Koehler (2006). Ele descreve o conhecimento que o professor precisa para
              integrar tecnologias ao ensino a partir de três bases: o conhecimento tecnológico, o
              pedagógico e o do conteúdo.
            </p>
            <p className="text-muted mt-4 leading-relaxed">
              Da combinação entre essas bases surgem mais quatro conhecimentos. O mais completo, no
              centro, é o próprio TPACK: usar a tecnologia de forma adequada para ensinar um
              conteúdo específico.
            </p>
          </div>
          <div className="min-w-0 flex-[1_1_320px]">
            <TpackDiagram />
          </div>
        </section>

        <section>
          <h2 className="text-[clamp(1.75rem,3vw,2.25rem)] leading-tight">Os sete construtos</h2>
          <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {CONSTRUCTS.map(([key, name]) => (
              <div key={key} className="border-ink border-t-2 pt-4">
                <h3 className="text-lg font-semibold">
                  {name} <span className="text-muted font-normal">({key})</span>
                </h3>
                <p className="text-muted mt-2 leading-relaxed">{CONSTRUCT_DESCRIPTIONS[key]}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-line bg-surface flex flex-wrap gap-10 rounded-[20px] border p-6 md:p-10">
          <h2 className="flex-[1_1_260px] text-[clamp(1.75rem,3vw,2.25rem)] leading-tight">
            O questionário TPACK.xs
          </h2>
          <div className="text-muted flex flex-[2_1_480px] flex-col gap-4 leading-relaxed">
            <p>
              O TPACK.xs é uma versão curta de questionário sobre o modelo, desenvolvida e validada
              por Schmid, Brianza e Petko (2020). São 28 afirmações, quatro para cada construto, em
              que o professor indica o quanto concorda, numa escala de 1 a 5.
            </p>
            <p>
              Neste sistema, a escala aceita valores com intervalo de 0,1, para dar mais detalhe às
              respostas. Também há três questões complementares sobre o uso de tecnologias digitais
              e um espaço opcional para comentários.
            </p>
            <p>
              As respostas são uma autoavaliação: mostram como os professores percebem os próprios
              conhecimentos, e não uma medida externa de desempenho.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-[clamp(1.75rem,3vw,2.25rem)] leading-tight">
            Como ler os resultados
          </h2>
          <p className="text-muted mt-4 max-w-3xl leading-relaxed">
            Para cada questão, o relatório calcula seis métricas e explica cada uma. A nota de um
            construto é a média das quatro questões dele, calculada para cada professor.
          </p>
          <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {METRICS.map(([name, description]) => (
              <div key={name}>
                <dt className="font-semibold">{name}</dt>
                <dd className="text-muted mt-1 leading-relaxed">{description}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted mt-8 max-w-3xl leading-relaxed">
            As interpretações e sugestões seguem regras definidas no trabalho de conclusão de curso
            que deu origem ao sistema. Por exemplo, médias abaixo de 3,5 indicam pouca confiança do
            grupo. Elas ajudam a orientar a conversa com a equipe, mas não substituem a análise de
            quem conhece a escola.
          </p>
        </section>

        <section className="text-muted text-sm">
          <h2 className="text-ink font-sans text-base font-semibold tracking-normal">
            Referências
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            <li>
              MISHRA, P.; KOEHLER, M. J. Technological pedagogical content knowledge: A framework
              for teacher knowledge. Teachers College Record, v. 108, n. 6, p. 1017-1054, 2006.
            </li>
            <li>
              SCHMID, M.; BRIANZA, E.; PETKO, D. Developing a short assessment instrument for
              Technological Pedagogical Content Knowledge (TPACK.xs) and comparing the factor
              structure of an integrative and a transformative model. Computers &amp; Education, v.
              157, 2020.
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
