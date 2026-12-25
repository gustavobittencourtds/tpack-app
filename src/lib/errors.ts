/** Erro esperado, com uma mensagem que pode ser mostrada ao usuário. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * O que pode ir para o log de um erro inesperado: o tipo, o código e onde aconteceu. A mensagem fica
 * de fora, porque a do banco e a do e-mail podem trazer dados pessoais, respostas ou links.
 */
export function errorSummary(error: unknown) {
  if (!(error instanceof Error)) return { name: "Desconhecido" };
  const code = (error as { code?: unknown }).code;
  return {
    name: error.name,
    ...(typeof code === "string" && { code }),
    at: (error.stack ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("at "))
      .slice(0, 4),
  };
}
