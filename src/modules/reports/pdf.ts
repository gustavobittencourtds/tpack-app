import { jsPDF } from "jspdf";
import autoTable, { type CellHookData } from "jspdf-autotable";
import { constructLabel } from "./constructs";
import { pdfText } from "./pdf-text";
import { formatModes, formatNumber } from "./statistics";
import type { RoundReport, TeacherHistory } from "./service";

const BRAND: [number, number, number] = [20, 99, 47];
const MARGIN = 14;

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function newDocument() {
  return new jsPDF({ unit: "mm", format: "a4" });
}

/** Posição logo abaixo da última tabela desenhada. */
function nextY(doc: jsPDF, gap = 10) {
  const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  return (last?.finalY ?? 20) + gap;
}

function ensureSpace(doc: jsPDF, y: number, needed: number) {
  if (y + needed > doc.internal.pageSize.getHeight() - MARGIN) {
    doc.addPage();
    return 20;
  }
  return y;
}

function heading(doc: jsPDF, text: string, y: number) {
  const top = ensureSpace(doc, y, 20);
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(16, 35, 26);
  doc.text(pdfText(text), MARGIN, top);
  return top + 3;
}

function lines(doc: jsPDF, texts: string[], y: number, size = 10) {
  doc.setFont("helvetica", "normal").setFontSize(size).setTextColor(63, 82, 73);
  let top = y;
  for (const text of texts) {
    const wrapped = doc.splitTextToSize(
      pdfText(text),
      doc.internal.pageSize.getWidth() - MARGIN * 2,
    );
    top = ensureSpace(doc, top, wrapped.length * 5);
    doc.text(wrapped, MARGIN, top);
    top += wrapped.length * 5;
  }
  return top;
}

function addPageNumbers(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(63, 82, 73);
    doc.text(
      `Página ${page} de ${pages}`,
      doc.internal.pageSize.getWidth() - MARGIN,
      doc.internal.pageSize.getHeight() - 8,
      { align: "right" },
    );
  }
}

const tableStyles = {
  margin: { left: MARGIN, right: MARGIN },
  headStyles: { fillColor: BRAND, textColor: 255, fontStyle: "bold" as const },
  styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2 },
  alternateRowStyles: { fillColor: [244, 247, 245] as [number, number, number] },
  didParseCell: ({ cell }: CellHookData) => {
    cell.text = cell.text.map(pdfText);
  },
};

/** Segue o relatório em PDF do sistema aprovado (Figura A.13 do artigo), com o resumo da v2. */
export function roundReportPdf(report: RoundReport, filterLabel: string | null) {
  const doc = newDocument();

  doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(16, 35, 26);
  doc.text(pdfText(`Relatório TPACK - ${report.label}`), MARGIN, 20);

  let y = lines(
    doc,
    [
      report.schoolName,
      `Data da rodada: ${report.openedAt ? dateFormatter.format(report.openedAt) : "-"}. Prazo: ${dateFormatter.format(report.closesAt)}.`,
      `Respostas: ${report.answered} de ${report.invited} professores (${report.responseRate}%).`,
      ...(report.effectiveStatus === "OPEN"
        ? ["Resultado parcial: a rodada ainda está aberta."]
        : []),
      ...(filterLabel
        ? [`Filtro: ${filterLabel}. Calculado sobre ${report.filteredCount} respostas.`]
        : []),
    ],
    28,
  );

  const constructs = report.sections.filter((section) => section.kind === "CONSTRUCT");
  y = heading(doc, "Resumo por construto", y + 6);
  autoTable(doc, {
    ...tableStyles,
    startY: y,
    head: [["Construto", "Respostas", "Média", "Desvio padrão", "Mediana", "Amplitude", "CV"]],
    body: constructs.map(({ key, title, construct }) =>
      construct
        ? [
            constructLabel({ key, title }),
            construct.n,
            formatNumber(construct.mean),
            formatNumber(construct.standardDeviation),
            formatNumber(construct.median),
            formatNumber(construct.range),
            `${formatNumber(construct.coefficientOfVariation)}%`,
          ]
        : [constructLabel({ key, title }), 0, "-", "-", "-", "-", "-"],
    ),
  });
  y = report.summary.length ? lines(doc, report.summary, nextY(doc, 6), 9) : nextY(doc, 0);

  for (const section of report.sections) {
    y = heading(doc, constructLabel(section), y + 8);
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [["Questão", "Média", "Desvio padrão", "Mediana", "Moda", "Amplitude", "CV"]],
      columnStyles: { 0: { cellWidth: 70 } },
      body: section.questions.map(({ text, statistics }) =>
        statistics
          ? [
              text,
              formatNumber(statistics.mean),
              formatNumber(statistics.standardDeviation),
              formatNumber(statistics.median),
              formatModes(statistics),
              formatNumber(statistics.range),
              `${formatNumber(statistics.coefficientOfVariation)}%`,
            ]
          : [text, "-", "-", "-", "-", "-", "-"],
      ),
    });
    y = nextY(doc, 0);
  }

  if (report.comments.length > 0) {
    y = heading(doc, "Comentários", y + 8);
    y = lines(
      doc,
      report.comments.map((comment) => `- ${comment}`),
      y + 4,
      9,
    );
  }

  addPageNumbers(doc);
  return doc.output("arraybuffer");
}

export function teacherHistoryPdf(history: TeacherHistory) {
  const doc = newDocument();
  const { teacher } = history;

  doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(16, 35, 26);
  doc.text(pdfText(teacher.name), MARGIN, 20);
  let y = lines(
    doc,
    [teacher.email, [teacher.area, teacher.stage].filter(Boolean).join(" - ")].filter(Boolean),
    28,
  );

  const answered = history.rounds.filter((round) => round.current);
  if (answered.length === 0) y = lines(doc, ["Nenhuma resposta enviada."], y + 6);

  for (const round of answered) {
    const view = round.current;
    if (!view) continue;
    y = heading(doc, round.label, y + 10);
    y = lines(
      doc,
      [`Enviado em ${view.submittedAt ? dateFormatter.format(view.submittedAt) : "-"}.`],
      y + 3,
      9,
    );

    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [["Construto", "Nota"]],
      body: view.sections
        .filter((section) => section.kind === "CONSTRUCT")
        .map((section) => [
          constructLabel(section),
          section.score === null ? "-" : formatNumber(section.score),
        ]),
    });

    autoTable(doc, {
      ...tableStyles,
      startY: nextY(doc, 4),
      head: [["Seção", "Questão", "Resposta"]],
      columnStyles: { 0: { cellWidth: 40 }, 2: { cellWidth: 30 } },
      body: view.sections.flatMap((section) =>
        section.answers.map((answer) => [section.title, answer.text, answer.value]),
      ),
    });
    y = nextY(doc, 0);
  }

  addPageNumbers(doc);
  return doc.output("arraybuffer");
}
