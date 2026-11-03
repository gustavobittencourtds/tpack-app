"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main
      id="conteudo"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4"
    >
      <h1 className="text-3xl">Algo deu errado</h1>
      <p className="text-muted">Não foi possível carregar esta página. Tente novamente.</p>
      <Button onClick={reset} className="self-start">
        Tentar novamente
      </Button>
    </main>
  );
}
