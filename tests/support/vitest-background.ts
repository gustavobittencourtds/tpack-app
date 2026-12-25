import { afterEach, vi } from "vitest";

const running = vi.hoisted(() => new Set<Promise<unknown>>());

vi.mock("@/lib/background", () => ({
  runInBackground: (task: Promise<unknown>) => {
    running.add(task);
  },
}));

// Fora de uma requisição, nada espera o trabalho em segundo plano. Sem isto, o e-mail de um teste
// chegaria à caixa do seguinte, ou travaria a limpeza das tabelas.
afterEach(async () => {
  while (running.size > 0) {
    const tasks = [...running];
    running.clear();
    await Promise.allSettled(tasks);
  }
});
