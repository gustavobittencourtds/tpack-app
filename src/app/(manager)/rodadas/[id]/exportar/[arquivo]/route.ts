import { requireManager } from "@/lib/auth/guards";
import { fileResponse, notFoundResponse } from "@/lib/download";
import { roundAnswersCsv, roundStatisticsCsv, toCsv } from "@/modules/reports/csv";
import { recordExport } from "@/modules/reports/export-log";
import { filtersLabel, parseReportFilters } from "@/modules/reports/filters";
import { roundReportPdf } from "@/modules/reports/pdf";
import { researchCsv, researchDictionary } from "@/modules/reports/research";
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
  const respond = async (body: string | ArrayBuffer, contentType: string) => {
    await recordExport({
      schoolId: manager.schoolId,
      userId: manager.userId,
      file: arquivo,
      source: { roundId: id.data },
    });
    return fileResponse(body, `rodada-${id.data.slice(-6)}-${arquivo}`, contentType);
  };

  switch (arquivo) {
    case "estatisticas.csv": {
      const report = await getRoundReport(manager.schoolId, id.data, filters);
      if (!report) return notFoundResponse();
      return respond(roundStatisticsCsv(report), CSV);
    }
    case "respostas.csv": {
      const table = await getRoundAnswersTable(manager.schoolId, id.data);
      if (!table) return notFoundResponse();
      return respond(roundAnswersCsv(table), CSV);
    }
    case "pesquisa.csv": {
      const table = await getRoundAnswersTable(manager.schoolId, id.data);
      if (!table) return notFoundResponse();
      return respond(researchCsv(table), CSV);
    }
    case "dicionario.csv": {
      const table = await getRoundAnswersTable(manager.schoolId, id.data);
      if (!table) return notFoundResponse();
      // Só descreve as colunas, sem dados de ninguém: não entra no registro de exportações.
      return fileResponse(
        toCsv(researchDictionary(table)),
        `rodada-${id.data.slice(-6)}-${arquivo}`,
        CSV,
      );
    }
    case "relatorio.pdf": {
      const report = await getRoundReport(manager.schoolId, id.data, filters);
      if (!report) return notFoundResponse();
      return respond(roundReportPdf(report, filtersLabel(filters)), "application/pdf");
    }
    default:
      return notFoundResponse();
  }
}
