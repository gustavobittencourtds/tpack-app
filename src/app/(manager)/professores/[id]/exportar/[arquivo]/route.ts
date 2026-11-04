import { requireManager } from "@/lib/auth/guards";
import { fileResponse, notFoundResponse } from "@/lib/download";
import { teacherAnswersCsv } from "@/modules/reports/csv";
import { teacherHistoryPdf } from "@/modules/reports/pdf";
import { getTeacherHistory } from "@/modules/reports/service";
import { teacherIdSchema } from "@/modules/teachers/schemas";

interface ExportContext {
  params: Promise<{ id: string; arquivo: string }>;
}

export async function GET(_request: Request, { params }: ExportContext) {
  const manager = await requireManager();
  const { id: rawId, arquivo } = await params;
  const id = teacherIdSchema.safeParse(rawId);
  if (!id.success) return notFoundResponse();

  const history = await getTeacherHistory(manager.schoolId, id.data);
  if (!history) return notFoundResponse();

  const name = `professor-${id.data.slice(-6)}`;
  switch (arquivo) {
    case "respostas.csv":
      return fileResponse(teacherAnswersCsv(history), `${name}.csv`, "text/csv; charset=utf-8");
    case "respostas.pdf":
      return fileResponse(teacherHistoryPdf(history), `${name}.pdf`, "application/pdf");
    default:
      return notFoundResponse();
  }
}
