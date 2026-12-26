import { cn } from "@/lib/utils";
import {
  countByRange,
  describeDistribution,
  describeRange,
  edgeLabel,
  RANGE_EDGES,
  scalePercent,
} from "./distribution";

interface DistributionPlotProps {
  values: number[];
  label: string;
}

/**
 * Uma coluna por faixa de meio ponto, com o número de professores escrito em cima. Mostra o que a
 * média esconde: dois grupos distantes e um grupo unido podem ter a mesma média.
 */
export function DistributionPlot({ values, label }: DistributionPlotProps) {
  if (values.length === 0) return null;

  const ranges = countByRange(values);
  const highest = Math.max(...ranges.map(({ count }) => count));

  return (
    <figure className="max-w-lg px-3">
      <div role="img" aria-label={`${label}. Notas ${describeDistribution(values)}.`}>
        <div className="border-line-strong grid h-26 grid-cols-8 gap-0.5 border-b">
          {ranges.map((range) => (
            <div
              key={range.from}
              title={describeRange(range)}
              className="flex h-full flex-col items-center justify-end"
            >
              {range.count > 0 && (
                <span className="text-sm leading-6 font-bold tabular-nums">{range.count}</span>
              )}
              <span
                className={cn(
                  "block w-full",
                  range.count === 0
                    ? "bg-track h-0.5"
                    : cn("rounded-t-sm", range.isLow ? "bg-chart-low" : "bg-chart-high"),
                )}
                // O número em cima ocupa 24 px, e as colunas dividem o resto da altura.
                style={
                  range.count > 0
                    ? { height: `calc((100% - 1.5rem) * ${range.count / highest})` }
                    : undefined
                }
              />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="text-muted relative mt-1 h-5 text-xs tabular-nums">
          {RANGE_EDGES.map((edge) => (
            <span
              key={edge}
              className="absolute -translate-x-1/2"
              style={{ left: `${scalePercent(edge)}%` }}
            >
              {edgeLabel(edge)}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
