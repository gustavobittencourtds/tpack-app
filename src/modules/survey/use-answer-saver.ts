"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveAnswerAction } from "./actions";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

const SAVE_DELAY_MS = 350;

/**
 * Salva cada resposta logo depois de alterada. Os envios ficam em fila para o último valor sempre
 * ser o gravado, e o que falhar continua pendente para a próxima tentativa.
 */
export function useAnswerSaver(token: string, onUnavailable: () => void) {
  const pending = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [status, setStatus] = useState<SaveStatus>("idle");

  const flush = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;

    queue.current = queue.current.then(async () => {
      if (pending.current.size === 0) return;
      setStatus("saving");

      for (const [questionId, value] of [...pending.current]) {
        try {
          const result = await saveAnswerAction(token, questionId, value);
          if (!result.ok) {
            if (result.reason === "unavailable" || result.reason === "consent_required") {
              onUnavailable();
            }
            setStatus("error");
            return;
          }
          // Só sai da fila se o valor não mudou enquanto era enviado.
          if (pending.current.get(questionId) === value) pending.current.delete(questionId);
        } catch {
          setStatus("error");
          return;
        }
      }
      setStatus(pending.current.size === 0 ? "saved" : "saving");
    });

    return queue.current.then(() => pending.current.size === 0);
  }, [onUnavailable, token]);

  const schedule = useCallback(
    (questionId: string, value: string) => {
      pending.current.set(questionId, value);
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // No celular, trocar de aplicativo pode encerrar a página sem aviso.
  useEffect(() => {
    function handleHidden() {
      if (document.visibilityState === "hidden") void flush();
    }
    document.addEventListener("visibilitychange", handleHidden);
    return () => document.removeEventListener("visibilitychange", handleHidden);
  }, [flush]);

  return { status, schedule, flush };
}
