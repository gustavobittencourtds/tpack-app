import { requireManager } from "@/lib/auth/guards";
import { fileResponse, notFoundResponse } from "@/lib/download";
import { roundAnswersCsv, roundStatisticsCsv } from "@/modules/reports/csv";
import { filtersLabel, parseReportFilters } from "@/modules/reports/filters";
import { roundReportPdf } from "@/modules/reports/pdf";
import { getRoundAnswersTable, getRoundReport } from "@/modules/reports/service";
import { idSchema } from "@/modules/rounds/schemas";

interface ExportContext {
  params: Promise<{ id: string; arquivo: string }>;
}

const CSV = "text/csv; charset=utf-8";

export async function GET(request: Request, { params }: ExportContext) {
  const manager = await requireManager();
  const { id: rawId, arquivo } = await params;
  const id = idSchema.safeParse(rawId);
  if (!id.success) return notFoundResponse();

  const filters = parseReportFilters(Object.fromEntries(new URL(request.url).searchParams));
  const name = (suffix: string) => `rodada-${id.data.slice(-6)}-${suffix}`;

  switch (arquivo) {
    case "estatisticas.csv": {
      const report = await getRoundReport(manager.schoolId, id.data, filters);
      if (!report) return notFoundResponse();
      return fileResponse(roundStatisticsCsv(report), name("estatisticas.csv"), CSV);
    }
    case "respostas.csv": {
      const table = await getRoundAnswersTable(manager.schoolId, id.data);
      if (!table) return notFoundResponse();
      return fileResponse(roundAnswersCsv(table), name("respostas.csv"), CSV);
    }
    case "relatorio.pdf": {
      const report = await getRoundReport(manager.schoolId, id.data, filters);
      if (!report) return notFoundResponse();
      return fileResponse(
        roundReportPdf(report, filtersLabel(filters)),
        name("relatorio.pdf"),
        "application/pdf",
      );
    }
    default:
      return notFoundResponse();
  }
}
