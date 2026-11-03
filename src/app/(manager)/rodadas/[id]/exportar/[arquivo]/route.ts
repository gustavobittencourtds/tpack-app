import { requireManager } from "@/lib/auth/guards";
import { roundAnswersCsv, roundStatisticsCsv } from "@/modules/reports/csv";
import { filtersLabel, parseReportFilters } from "@/modules/reports/filters";
import { roundReportPdf } from "@/modules/reports/pdf";
import { getRoundAnswersTable, getRoundReport } from "@/modules/reports/service";

interface ExportContext {
  params: Promise<{ id: string; arquivo: string }>;
}

function download(body: string | ArrayBuffer, filename: string, contentType: string) {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      // Há dados pessoais: nada de cache compartilhado.
      "Cache-Control": "private, no-store",
    },
  });
}

const notFound = () => new Response("Não encontrado", { status: 404 });

export async function GET(request: Request, { params }: ExportContext) {
  const manager = await requireManager();
  const { id, arquivo } = await params;
  const filters = parseReportFilters(Object.fromEntries(new URL(request.url).searchParams));
  const name = (suffix: string) => `rodada-${id.slice(-6)}-${suffix}`;

  switch (arquivo) {
    case "estatisticas.csv": {
      const report = await getRoundReport(manager.schoolId, id, filters);
      if (!report) return notFound();
      return download(
        roundStatisticsCsv(report),
        name("estatisticas.csv"),
        "text/csv; charset=utf-8",
      );
    }
    case "respostas.csv": {
      const table = await getRoundAnswersTable(manager.schoolId, id);
      if (!table) return notFound();
      return download(roundAnswersCsv(table), name("respostas.csv"), "text/csv; charset=utf-8");
    }
    case "relatorio.pdf": {
      const report = await getRoundReport(manager.schoolId, id, filters);
      if (!report) return notFound();
      return download(
        roundReportPdf(report, filtersLabel(filters)),
        name("relatorio.pdf"),
        "application/pdf",
      );
    }
    default:
      return notFound();
  }
}
