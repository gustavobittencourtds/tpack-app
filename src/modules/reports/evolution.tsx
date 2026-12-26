import type { Route } from "next";
import Link from "next/link";
import { scalePercent } from "./distribution";
import { differenceLabel, formatNumber } from "./statistics";

export interface EvolutionRow {
  key: string;
  label: string;
  href?: Route;
  /** A nota em cada rodada, da primeira para a última. */
  values: number[];
}

interface EvolutionProps {
  rows: EvolutionRow[];
  /** O nome de cada rodada, na mesma ordem dos valores. */
  rounds: string[];
}

/** De onde cada nota saiu e aonde chegou, na escala de 1 a 5. Os valores ficam sempre escritos. */
export function Evolution({ rows, rounds }: EvolutionProps) {
  const first = rounds[0] ?? "";
  const last = rounds.at(-1) ?? "";

  return (
    <div>
      <ul className="text-muted flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-hidden="true">
        <li className="flex items-center gap-2">
          <span className="border-line-strong bg-surface size-3 rounded-full border-2" />
          {first}
        </li>
        {rounds.length > 2 && (
          <li className="flex items-center gap-2">
            <span className="bg-line-strong size-2 rounded-full" />
            Entre elas
          </li>
        )}
        <li className="flex items-center gap-2">
          <span className="bg-chart-high size-3 rounded-full" />
          {last}
        </li>
      </ul>
      <ul className="mt-4 flex flex-col gap-4">
        {rows.map(({ key, label, href, values }) => {
          const start = values[0] ?? 0;
          const end = values.at(-1) ?? 0;
          return (
            <li key={key}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                {href ? (
                  <Link
                    href={href}
                    className="min-w-0 font-medium wrap-break-word underline-offset-2 hover:underline"
                  >
                    {label}
                  </Link>
                ) : (
                  <span className="min-w-0 font-medium wrap-break-word">{label}</span>
                )}
                <span className="text-sm tabular-nums">
                  {values.map((value, index) => (
                    <span key={index}>
                      {index > 0 && (
                        <>
                          <span aria-hidden="true"> → </span>
                          <span className="sr-only"> para </span>
                        </>
                      )}
                      {formatNumber(value)}
                    </span>
                  ))}
                  <strong className="ml-3 inline-block min-w-13 text-right">
                    <span className="sr-only">, diferença: </span>
                    {differenceLabel(end - start)}
                  </strong>
                </span>
              </div>
              <div className="px-2">
                <svg aria-hidden="true" width="100%" height={24} className="block overflow-visible">
                  <line x1="0" x2="100%" y1={12} y2={12} className="stroke-track" strokeWidth={2} />
                  <line
                    x1={`${scalePercent(Math.min(...values))}%`}
                    x2={`${scalePercent(Math.max(...values))}%`}
                    y1={12}
                    y2={12}
                    className="stroke-line-strong"
                    strokeWidth={2}
                  />
                  {values.slice(1, -1).map((value, index) => (
                    <circle
                      key={index}
                      cx={`${scalePercent(value)}%`}
                      cy={12}
                      r={4}
                      className="fill-line-strong stroke-surface"
                    >
                      <title>{`${rounds[index + 1]}: ${formatNumber(value)}`}</title>
                    </circle>
                  ))}
                  <circle
                    cx={`${scalePercent(end)}%`}
                    cy={12}
                    r={6}
                    className="fill-chart-high stroke-surface"
                    strokeWidth={2}
                  >
                    <title>{`${last}: ${formatNumber(end)}`}</title>
                  </circle>
                  <circle
                    cx={`${scalePercent(start)}%`}
                    cy={12}
                    r={end === start ? 9 : 5}
                    className={`stroke-line-strong ${end === start ? "fill-none" : "fill-surface"}`}
                    strokeWidth={2}
                  >
                    <title>{`${first}: ${formatNumber(start)}`}</title>
                  </circle>
                </svg>
              </div>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="text-muted relative mx-2 mt-1 h-5 text-xs tabular-nums">
        {[1, 2, 3, 4, 5].map((point) => (
          <span
            key={point}
            className="absolute -translate-x-1/2"
            style={{ left: `${scalePercent(point)}%` }}
          >
            {point}
          </span>
        ))}
      </div>
    </div>
  );
}
