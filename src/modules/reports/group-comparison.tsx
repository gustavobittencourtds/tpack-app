import { cn } from "@/lib/utils";
import { MEAN_THRESHOLD } from "./interpretation";
import type { GroupComparison } from "./service";
import { formatNumber } from "./statistics";

interface GroupComparisonTableProps {
  comparison: GroupComparison;
  /** "Área" ou "Etapa". */
  heading: string;
}

/** Uma linha por grupo e uma coluna por construto, para comparar áreas ou etapas de uma vez. */
export function GroupComparisonTable({ comparison, heading }: GroupComparisonTableProps) {
  return (
    // Em telas estreitas a tabela rola para o lado, e o foco permite rolar pelo teclado.
    <div
      role="region"
      aria-label={`Notas por ${heading.toLowerCase()}`}
      tabIndex={0}
      className="relative overflow-x-auto rounded-lg"
    >
      <table className="w-full min-w-150 border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th
              scope="col"
              className="bg-surface border-line sticky left-0 z-10 border-b py-2 pr-3 text-left font-semibold"
            >
              {heading}
            </th>
            {comparison.constructs.map(({ key, title }) => (
              <th
                key={key}
                scope="col"
                className="border-line border-b px-1.5 py-2 text-center font-semibold"
              >
                <abbr title={title} className="no-underline">
                  {key}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.groups.map((group) => (
            <tr key={group.label}>
              <th
                scope="row"
                className="bg-surface border-line sticky left-0 z-10 w-40 max-w-40 border-b py-2 pr-3 text-left font-medium sm:w-auto sm:max-w-60"
              >
                {group.label}
                <span className="text-muted block text-xs font-normal">
                  {group.respondents === 1 ? "1 resposta" : `${group.respondents} respostas`}
                </span>
              </th>
              {group.means.map((mean, index) => {
                const isLow = mean !== null && mean < MEAN_THRESHOLD;
                return (
                  <td
                    key={comparison.constructs[index]?.key}
                    className="border-line border-b px-1 py-2 text-center"
                  >
                    <span
                      className={cn(
                        "inline-block min-w-12 rounded-md px-1.5 py-1 tabular-nums",
                        isLow && "bg-warning-soft text-warning font-bold",
                      )}
                    >
                      {mean === null ? "–" : formatNumber(mean)}
                      {isLow && <span className="sr-only">, abaixo de 3,5</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
