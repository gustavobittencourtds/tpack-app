import { MEAN_THRESHOLD } from "./interpretation";
import type { SectionResult } from "./service";

/**
 * Sugestões para quando a nota de um construto fica abaixo de 3,5. Não vêm do sistema aprovado nem do
 * TPACK.xs: foram escritas para a v2, a partir dos quatro itens de cada construto e dos estudos de
 * formação de professores citados no guia. Falam em apoio, e não em quem "não sabe", porque o
 * questionário é uma autoavaliação. As sugestões aprovadas, por métrica, continuam em cada questão.
 */
export const CONSTRUCT_SUGGESTIONS: Record<string, string> = {
  PK: "promova observação de aulas entre colegas e conversas sobre como adaptar o ensino a diferentes estudantes e variar as formas de avaliar.",
  CK: "forme grupos de estudo por área sobre os conceitos, as teorias e a história da disciplina, e leve o que for estudado para o planejamento das aulas.",
  TK: "ofereça momentos para conhecer e praticar tecnologias diferentes, sempre ligados a uma aula que o professor vai dar, e combine quem ajuda nas dúvidas técnicas.",
  PCK: "incentive o planejamento conjunto por disciplina: escolher a abordagem, criar tarefas e exercícios e combinar como avaliar.",
  TPK: "proponha que cada professor teste uma tecnologia em uma atividade e discuta com o grupo no que ela ajudou, no que atrapalhou e quando vale a pena usá-la.",
  TCK: "reúna os professores por área para conhecer as tecnologias usadas hoje na pesquisa da disciplina, o que elas mudaram e onde acompanhar esses debates.",
  TPACK:
    "planejem juntos uma aula que una conteúdo, forma de ensinar e tecnologia, apliquem e revisem o resultado.",
};

export const CONSTRUCT_SUGGESTION_LABEL = "Para este construto:";

export const CONSTRUCT_SUGGESTION_SOURCE =
  "As sugestões por construto foram inspiradas em estudos sobre formação de professores e não fazem parte do TPACK.xs. As referências estão no guia do sistema.";

/** A sugestão vale para a nota do construto, e não para cada questão dele. */
export function constructSuggestion({
  key,
  kind,
  construct,
}: Pick<SectionResult, "key" | "kind" | "construct">) {
  if (kind !== "CONSTRUCT" || !construct || construct.mean >= MEAN_THRESHOLD) return null;
  return CONSTRUCT_SUGGESTIONS[key] ?? null;
}
