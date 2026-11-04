import { cn } from "@/lib/utils";
import { MEAN_THRESHOLD } from "./interpretation";
import { formatNumber } from "./statistics";

const percentOf = (value: number) => ((value - 1) / 4) * 100;

/**
 * Média na escala de 1 a 5. Abaixo de 3,5, o limite de interpretação do sistema aprovado, a barra
 * fica laranja. A cor nunca aparece sozinha: o valor fica escrito e essas médias ganham um rótulo.
 */
export function MeanBar({ value, label }: { value: number | null; label: string }) {
  if (value === null) {
    return <p className="text-muted text-sm">Sem respostas</p>;
  }

  const isLow = value < MEAN_THRESHOLD;
  const text = formatNumber(value);

  return (
    <div className="flex items-center gap-3" title={`${label}: média ${text}`}>
      <div aria-hidden="true" className="bg-track h-3.5 min-w-0 flex-1 rounded-md">
        <div
          className={cn("h-full rounded-md", isLow ? "bg-chart-low" : "bg-chart-high")}
          style={{ width: `${percentOf(value)}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right font-bold tabular-nums">{text}</span>
      <span className="sr-only">{isLow ? "abaixo de 3,5" : "a partir de 3,5"}</span>
    </div>
  );
}

export function LowMeanTag({ value }: { value: number | null }) {
  if (value === null || value >= MEAN_THRESHOLD) return null;
  return (
    <span aria-hidden="true" className="text-warning text-sm font-medium">
      Abaixo de 3,5
    </span>
  );
}
