import { after } from "next/server";

/**
 * Mantém a tarefa viva depois da resposta. Na Vercel, a função pode congelar assim que responde.
 * A tarefa precisa tratar os próprios erros.
 */
export function runInBackground(task: Promise<unknown>) {
  try {
    after(() => task);
  } catch {
    // Fora de uma requisição, como em scripts e testes, a promessa já está em execução.
  }
}
