import { requireManager } from "@/lib/auth/guards";
import { teacherAnswersCsv } from "@/modules/reports/csv";
import { teacherHistoryPdf } from "@/modules/reports/pdf";
import { getTeacherHistory } from "@/modules/reports/service";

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

export async function GET(_request: Request, { params }: ExportContext) {
  const manager = await requireManager();
  const { id, arquivo } = await params;

  const history = await getTeacherHistory(manager.schoolId, id);
  if (!history) return new Response("Não encontrado", { status: 404 });

  const name = `professor-${id.slice(-6)}`;
  switch (arquivo) {
    case "respostas.csv":
      return download(teacherAnswersCsv(history), `${name}.csv`, "text/csv; charset=utf-8");
    case "respostas.pdf":
      return download(teacherHistoryPdf(history), `${name}.pdf`, "application/pdf");
    default:
      return new Response("Não encontrado", { status: 404 });
  }
}
