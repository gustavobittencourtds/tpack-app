/** Guardada com cada aceite. Mude a versão sempre que o texto mudar. */
export const CONSENT_VERSION = "2026-11-v1";

export function consentParagraphs(schoolName: string, contactEmail: string | null) {
  return [
    `Suas respostas serão usadas por ${schoolName} para conhecer as competências da equipe docente e apoiar decisões de formação.`,
    "A gestão da escola verá as suas respostas individuais, identificadas com o seu nome e e-mail, além dos resultados do grupo.",
    "Ao enviar, você receberá uma cópia das respostas por e-mail.",
    contactEmail
      ? `Para dúvidas ou pedidos sobre os seus dados, fale com a escola: ${contactEmail}.`
      : "Para dúvidas ou pedidos sobre os seus dados, fale com a escola.",
  ];
}
