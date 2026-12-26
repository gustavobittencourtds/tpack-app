"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { processEmailsAction } from "./actions";

interface SendProgressProps {
  roundId: string;
  pending: number;
  autoStart: boolean;
}

type Progress =
  | { phase: "idle" }
  | { phase: "sending"; total: number; done: number }
  | { phase: "finished"; sent: number; failed: number }
  | { phase: "error" };

export function SendProgress({ roundId, pending, autoStart }: SendProgressProps) {
  const router = useRouter();
  const [progress, setProgress] = useState<Progress>({ phase: "idle" });
  const hasStarted = useRef(false);

  const start = useCallback(async () => {
    if (hasStarted.current) return;
    hasStarted.current = true;

    let done = 0;
    let remaining = pending;
    let failed = 0;
    setProgress({ phase: "sending", total: pending, done: 0 });

    while (remaining > 0) {
      const result = await processEmailsAction(roundId);
      if (!result) {
        setProgress({ phase: "error" });
        hasStarted.current = false;
        router.refresh();
        return;
      }
      if (result.processed === 0) break;

      done += result.processed;
      remaining = result.remaining;
      failed = result.failed;
      setProgress({ phase: "sending", total: done + remaining, done });
    }

    setProgress({ phase: "finished", sent: Math.max(0, done - failed), failed });
    hasStarted.current = false;
    router.replace(`/rodadas/${roundId}?aba=professores`);
    router.refresh();
  }, [pending, roundId, router]);

  useEffect(() => {
    // O envio segue em um laço, e o estado acompanha cada lote concluído.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (autoStart && pending > 0) void start();
  }, [autoStart, pending, start]);

  if (progress.phase === "sending") {
    const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <div className="border-line bg-surface flex flex-col gap-3 rounded-[18px] border p-4 sm:p-6">
        <p className="font-semibold" role="status">
          Enviando e-mails: {progress.done} de {progress.total}
        </p>
        <div
          role="progressbar"
          aria-label="Progresso do envio"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="bg-track h-3 rounded-md"
        >
          <div
            className="bg-chart-high h-3 rounded-md transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-muted text-sm">
          Mantenha esta página aberta. Se sair, o envio pode ser retomado depois.
        </p>
      </div>
    );
  }

  if (progress.phase === "finished") {
    return progress.failed > 0 ? (
      <Alert variant="warning" role="alert">
        Envio concluído, mas{" "}
        {progress.failed === 1 ? "1 e-mail falhou" : `${progress.failed} e-mails falharam`}. Confira
        a lista abaixo e reenvie.
      </Alert>
    ) : (
      <Alert variant="success" role="status">
        Envio concluído:{" "}
        {progress.sent === 1 ? "1 e-mail enviado" : `${progress.sent} e-mails enviados`}.
      </Alert>
    );
  }

  if (pending === 0) return null;

  return (
    <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <p>
        {progress.phase === "error" && "O envio foi interrompido. "}
        {pending === 1 ? "1 e-mail aguarda envio." : `${pending} e-mails aguardam envio.`}
      </p>
      <Button onClick={() => void start()}>Continuar envio</Button>
    </Alert>
  );
}
