import {
  Activity,
  AlertTriangle,
  ChartColumn,
  MoveHorizontal,
  Percent,
  Sigma,
  SplitSquareVertical,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import tpackFigure from "@/assets/tpack-original.png";
import { CONSTRUCT_SUGGESTIONS } from "@/modules/reports/construct-suggestions";
import { CONSTRUCT_DESCRIPTIONS } from "@/modules/reports/constructs";
import { METRIC_TEXTS, interpret } from "@/modules/reports/interpretation";
import { summarize } from "@/modules/reports/statistics";

export const metadata: Metadata = {
  title: "O modelo TPACK",
  description:
    "O que é o modelo TPACK, como funciona o questionário TPACK.xs e como ler os resultados.",
};

const SECTIONS = [
  ["o-que-e", "O que é"],
  ["construtos", "Os sete construtos"],
  ["questionario", "O questionário"],
  ["metricas", "As métricas"],
  ["alertas", "Quando o relatório alerta"],
  ["sugestoes", "Sugestões por construto"],
] as const;

const CONSTRUCT_GROUPS = [
  {
    title: "As três bases",
    items: [
      ["TK", "Conhecimento tecnológico", "Technological Knowledge"],
      ["PK", "Conhecimento pedagógico", "Pedagogical Knowledge"],
      ["CK", "Conhecimento do conteúdo", "Content Knowledge"],
    ],
  },
  {
    title: "Onde as bases se encontram",
    items: [
      ["TPK", "Conhecimento tecnológico pedagógico", "Technological Pedagogical Knowledge"],
      ["TCK", "Conhecimento tecnológico do conteúdo", "Technological Content Knowledge"],
      ["PCK", "Conhecimento pedagógico do conteúdo", "Pedagogical Content Knowledge"],
    ],
  },
  {
    title: "O centro",
    items: [
      [
        "TPACK",
        "Conhecimento tecnológico pedagógico do conteúdo",
        "Technological Pedagogical Content Knowledge",
      ],
    ],
  },
] as const;

const QUESTIONNAIRE_FACTS = [
  ["28", "afirmações, quatro para cada construto"],
  ["1 a 5", "de 0,1 em 0,1, para mais detalhe"],
  ["3", "questões complementares sobre tecnologias digitais"],
  ["1", "espaço opcional para comentários"],
] as const;

// O mesmo exemplo do trabalho de conclusão de curso, calculado pelo próprio sistema.
const EXAMPLE_ANSWERS = [3.0, 3.2];

const METRIC_DETAILS: Record<string, { icon: LucideIcon; description: string }> = {
  mean: { icon: Sigma, description: "O valor médio das respostas." },
  standardDeviation: {
    icon: Activity,
    description: "O quanto as respostas variaram em torno da média.",
  },
  median: {
    icon: SplitSquareVertical,
    description: "A resposta do meio, quando todas são colocadas em ordem.",
  },
  mode: {
    icon: ChartColumn,
    description:
      "A resposta mais comum. Quando há empate, todas aparecem. Com três ou mais respostas, todas diferentes, o relatório mostra “Sem moda”.",
  },
  range: { icon: MoveHorizontal, description: "A diferença entre a menor e a maior resposta." },
  coefficientOfVariation: {
    icon: Percent,
    description: "A variação em relação à média, em porcentagem.",
  },
};

const sectionTitle = "text-[clamp(1.75rem,3vw,2.25rem)] leading-tight";

export default function GuidePage() {
  const example = summarize(EXAMPLE_ANSWERS);
  const readings = example ? interpret(example) : [];

  return (
    <>
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-310 px-6 pt-10 pb-12 md:pt-14">
          <p className="text-brand-accent mb-4 font-semibold">Guia</p>
          <h1 className="max-w-3xl text-[clamp(2.5rem,5vw,4rem)] leading-[1.05]">
            O modelo TPACK e o questionário TPACK.xs
          </h1>
          <p className="text-brand-muted mt-5 max-w-2xl text-lg leading-relaxed">
            Um guia rápido para entender o que o questionário mede e como ler os resultados da sua
            escola.
          </p>
          <nav aria-label="Nesta página" className="mt-9">
            <ul className="flex flex-wrap gap-2">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="flex min-h-11 items-center rounded-full border border-white/25 px-4 text-sm font-medium hover:bg-white/10"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      <div className="mx-auto flex max-w-310 flex-col gap-20 px-6 py-16">
        <section id="o-que-e" className="flex flex-wrap items-center gap-x-14 gap-y-10">
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className={sectionTitle}>O que é o TPACK</h2>
            <p className="text-muted mt-4 leading-relaxed">
              O TPACK (Technological Pedagogical Content Knowledge) é um modelo teórico proposto por
              Mishra e Koehler (2006). Ele descreve o conhecimento que o professor precisa para
              integrar tecnologias ao ensino a partir de três bases: o conhecimento tecnológico, o
              pedagógico e o do conteúdo.
            </p>
            <p className="text-muted mt-4 leading-relaxed">
              Da combinação entre essas bases surgem mais quatro conhecimentos. O mais completo, no
              centro, é o próprio TPACK: usar a tecnologia de forma adequada para ensinar um
              conteúdo específico. O círculo tracejado lembra que tudo isso acontece dentro de um
              contexto: a escola, a turma e os recursos disponíveis.
            </p>
          </div>
          <figure className="border-line bg-surface min-w-0 flex-[1_1_360px] rounded-[20px] border p-5 sm:p-7">
            <Image
              src={tpackFigure}
              alt="Diagrama do modelo TPACK, em inglês: três círculos sobrepostos de conhecimento tecnológico (TK), pedagógico (PK) e do conteúdo (CK). As sobreposições formam TPK, TCK e PCK, e o centro é o TPACK. Um círculo tracejado em volta representa os contextos."
              sizes="(min-width: 1024px) 560px, 100vw"
              placeholder="blur"
              className="mx-auto h-auto w-full max-w-130"
            />
            <figcaption className="text-muted mt-4 text-center text-sm leading-relaxed">
              Modelo TPACK. Reproduzido com permissão do editor, © 2012 by{" "}
              <a href="https://tpack.org" className="text-primary font-semibold underline">
                tpack.org
              </a>
              .
            </figcaption>
          </figure>
        </section>

        <section id="construtos">
          <h2 className={sectionTitle}>Os sete construtos</h2>
          <p className="text-muted mt-4 max-w-3xl leading-relaxed">
            O questionário mede cada um deles separadamente. Os nomes em inglês são os da figura.
          </p>
          <div className="mt-10 flex flex-col gap-10">
            {CONSTRUCT_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="text-muted text-sm font-semibold tracking-wide uppercase">
                  {group.title}
                </h3>
                <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map(([key, name, english]) => (
                    <li
                      key={key}
                      className="border-line bg-surface flex flex-col gap-3 rounded-[18px] border p-6"
                    >
                      <span className="bg-primary-soft text-primary self-start rounded-full px-3 py-1 text-sm font-bold">
                        {key}
                      </span>
                      <div>
                        <p className="text-lg leading-snug font-semibold">{name}</p>
                        <p className="text-muted mt-0.5 text-sm italic" lang="en">
                          {english}
                        </p>
                      </div>
                      <p className="text-muted leading-relaxed">{CONSTRUCT_DESCRIPTIONS[key]}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section
          id="questionario"
          className="border-line bg-surface rounded-[20px] border p-6 md:p-10"
        >
          <div className="flex flex-wrap gap-x-10 gap-y-6">
            <h2 className={`flex-[1_1_260px] ${sectionTitle}`}>O questionário TPACK.xs</h2>
            <div className="text-muted flex flex-[2_1_480px] flex-col gap-4 leading-relaxed">
              <p>
                O TPACK.xs é uma versão curta de questionário sobre o modelo, desenvolvida e
                validada por Schmid, Brianza e Petko (2020). Em cada afirmação, o professor indica o
                quanto concorda.
              </p>
              <p>
                As respostas são uma autoavaliação: mostram como os professores percebem os próprios
                conhecimentos, e não uma medida externa de desempenho.
              </p>
            </div>
          </div>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUESTIONNAIRE_FACTS.map(([value, label]) => (
              <li key={label} className="bg-page flex flex-col gap-1 rounded-2xl p-5">
                <span className="font-display text-primary text-3xl font-bold">{value}</span>
                <span className="text-muted leading-snug">{label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="metricas">
          <h2 className={sectionTitle}>As métricas de cada questão</h2>
          <p className="text-muted mt-4 max-w-3xl leading-relaxed">
            Para cada questão, o relatório calcula seis métricas e explica cada uma. A nota de um
            construto é a média das quatro questões dele, calculada para cada professor.
          </p>
          <p className="bg-primary-soft text-ink mt-6 inline-block rounded-full px-4 py-2 text-sm">
            <span className="font-semibold">Exemplo:</span> duas respostas,{" "}
            <span className="font-semibold tabular-nums">3,0</span> e{" "}
            <span className="font-semibold tabular-nums">3,2</span>
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {readings.map((reading) => {
              const { icon: Icon, description } = METRIC_DETAILS[reading.key] ?? {
                icon: Sigma,
                description: reading.definition,
              };
              return (
                <li
                  key={reading.key}
                  className="border-line bg-surface flex flex-col gap-4 rounded-[18px] border p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="bg-primary-soft text-primary flex size-11 shrink-0 items-center justify-center rounded-full">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <p className="text-right">
                      <span className="font-display block text-[28px] leading-none font-bold tabular-nums">
                        {reading.value}
                      </span>
                      <span className="text-muted text-xs">no exemplo</span>
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">{reading.name}</h3>
                    <p className="text-muted mt-1.5 leading-relaxed">{description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section id="alertas">
          <h2 className={sectionTitle}>Quando o relatório chama atenção</h2>
          <p className="text-muted mt-4 max-w-3xl leading-relaxed">
            Cada métrica é comparada com um limite definido no trabalho de conclusão de curso que
            deu origem ao sistema. Quando passa do limite, o relatório mostra a leitura e a sugestão
            abaixo. Elas orientam a conversa com a equipe, mas não substituem a análise de quem
            conhece a escola.
          </p>
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {Object.entries(METRIC_TEXTS).map(([key, metric]) => (
              <li
                key={key}
                className="border-line bg-surface flex flex-col gap-3 rounded-[18px] border p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold">{metric.name}</h3>
                  <span className="bg-warning-soft text-warning inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold">
                    <AlertTriangle aria-hidden="true" className="size-4" />
                    {metric.attention}
                  </span>
                </div>
                <p className="leading-relaxed">{metric.high[0]}</p>
                <p className="text-muted leading-relaxed">
                  <span className="text-ink font-semibold">Sugestão:</span> {metric.high[1]}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section id="sugestoes">
          <h2 className={sectionTitle}>Sugestões por construto</h2>
          <p className="text-muted mt-4 max-w-3xl leading-relaxed">
            Quando a nota de um construto fica abaixo de 3,5, o relatório mostra também uma sugestão
            para ele. Esses textos foram escritos para o sistema, a partir das afirmações do
            questionário e de estudos sobre formação de professores (Harris, Mishra e Koehler, 2009;
            Jiménez Sierra e colegas, 2023; Fukaya e colegas, 2024; Tondeur e colegas, 2025). Eles
            não fazem parte do TPACK.xs e são um ponto de partida, sem garantia de resultado.
          </p>
          <dl className="border-line bg-surface mt-8 rounded-[18px] border px-6">
            {CONSTRUCT_GROUPS.flatMap((group) => group.items.map(([key]) => key)).map((key) => (
              <div
                key={key}
                className="border-line flex flex-col gap-x-6 gap-y-1 border-b py-4 last:border-b-0 sm:flex-row"
              >
                <dt className="text-primary w-20 shrink-0 font-bold">{key}</dt>
                <dd className="leading-relaxed first-letter:uppercase">
                  {CONSTRUCT_SUGGESTIONS[key]}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="text-muted text-sm">
          <h2 className="text-ink font-sans text-base font-semibold tracking-normal">
            Referências
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            <li>
              FUKAYA, T.; NAKAMURA, D.; KITAYAMA, Y.; NAKAGOSHI, T. A systematic review and
              meta-analysis of intervention studies on mathematics and science pedagogical content
              knowledge. Frontiers in Education, v. 9, 1435758, 2024.
            </li>
            <li>
              HARRIS, J.; MISHRA, P.; KOEHLER, M. Teachers&apos; technological pedagogical content
              knowledge and learning activity types: Curriculum-based technology integration
              reframed. Journal of Research on Technology in Education, v. 41, n. 4, p. 393-416,
              2009.
            </li>
            <li>
              JIMÉNEZ SIERRA, Á. A.; ORTEGA IGLESIAS, J. M.; CABERO-ALMENARA, J.;
              PALACIOS-RODRÍGUEZ, A. Development of the teacher&apos;s technological pedagogical
              content knowledge (TPACK) from the Lesson Study: A systematic review. Frontiers in
              Education, v. 8, 1078913, 2023.
            </li>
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
            <li>
              TONDEUR, J.; TREVISAN, O.; HOWARD, S. K.; VAN BRAAK, J. Preparing preservice teachers
              to teach with digital technologies: An update of effective SQD-strategies. Computers
              &amp; Education, v. 232, 105262, 2025.
            </li>
            <li>
              Figura do modelo TPACK: reproduzida com permissão do editor, © 2012 by tpack.org.
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
