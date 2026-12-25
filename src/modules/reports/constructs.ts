const ACRONYMS = new Set(["PK", "CK", "TK", "PCK", "TPK", "TCK", "TPACK"]);

/**
 * O questionário mantém os títulos do sistema aprovado. No TCK, o título de lá, "do conteúdo
 * tecnológico", difere do nome usado no artigo e no guia, que é o que os relatórios mostram.
 */
export const REPORT_TITLES: Record<string, string> = {
  TCK: "Conhecimento tecnológico do conteúdo",
};

/** O nome com a sigla do guia. Seções fora do modelo, como a de TDIC, ficam só com o nome. */
export function constructLabel({ key, title }: { key: string; title: string }) {
  return ACRONYMS.has(key) ? `${title} (${key})` : title;
}

/** Explicações curtas dos construtos do modelo TPACK (Mishra e Koehler, 2006). */
export const CONSTRUCT_DESCRIPTIONS: Record<string, string> = {
  PK: "Conhecimento sobre como ensinar: métodos, estratégias, gestão da turma e avaliação da aprendizagem, de forma geral.",
  CK: "Domínio do conteúdo da disciplina: conceitos, teorias e a forma de pensar própria da área.",
  TK: "Familiaridade com tecnologias: saber usá-las, acompanhar novidades e resolver problemas técnicos.",
  PCK: "Saber ensinar um conteúdo específico: as melhores formas de representá-lo e as dificuldades comuns dos estudantes.",
  TPK: "Saber como as tecnologias mudam o ensino e a aprendizagem, e escolher ferramentas adequadas a cada estratégia pedagógica.",
  TCK: "Saber como tecnologia e conteúdo se influenciam: quais ferramentas representam ou transformam os conceitos da área.",
  TPACK:
    "A integração dos três conhecimentos: ensinar um conteúdo específico usando tecnologias de forma pedagogicamente adequada.",
  TDIC: "Questões complementares sobre o uso de tecnologias digitais na prática docente. Não fazem parte dos construtos do TPACK.xs.",
};
