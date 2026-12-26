import { jsPDF } from "jspdf";
import autoTable, { type CellHookData } from "jspdf-autotable";
import {
  CONSTRUCT_SUGGESTION_LABEL,
  CONSTRUCT_SUGGESTION_SOURCE,
  constructSuggestion,
} from "./construct-suggestions";
import { constructLabel } from "./constructs";
import {
  countByRange,
  DISTRIBUTION_LEGEND,
  edgeLabel,
  RANGE_EDGES,
  scalePercent,
} from "./distribution";
import { MEAN_THRESHOLD, METRIC_TEXTS } from "./interpretation";
import { pdfText } from "./pdf-text";
import { NO_PRIORITIES, PRIORITIES_RULE } from "./priorities";
import { formatModes, formatNumber } from "./statistics";
import type { GroupComparison, QuestionResult, RoundReport, TeacherHistory } from "./service";

type Rgb = [number, number, number];

// As mesmas cores da tela.
const BRAND: Rgb = [20, 99, 47];
const INK: Rgb = [16, 35, 26];
const MUTED: Rgb = [63, 82, 73];
const TRACK: Rgb = [229, 236, 231];
const LINE: Rgb = [124, 140, 131];
const CHART_LOW: Rgb = [201, 111, 26];
const WARNING: Rgb = [122, 61, 5];
const WARNING_SOFT: Rgb = [251, 240, 227];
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
  doc
    .setFont("helvetica", "bold")
    .setFontSize(13)
    .setTextColor(...INK);
  doc.text(pdfText(text), MARGIN, top);
  return top + 3;
}

function lines(doc: jsPDF, texts: string[], y: number, size = 10) {
  doc
    .setFont("helvetica", "normal")
    .setFontSize(size)
    .setTextColor(...MUTED);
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
    doc
      .setFont("helvetica", "normal")
      .setFontSize(8)
      .setTextColor(...MUTED);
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

function scaleAxis(
  doc: jsPDF,
  left: number,
  width: number,
  y: number,
  points: number[] = [1, 2, 3, 4, 5],
) {
  doc
    .setFont("helvetica", "normal")
    .setFontSize(7)
    .setTextColor(...MUTED);
  for (const point of points) {
    doc.text(edgeLabel(point), left + (scalePercent(point) / 100) * width, y, { align: "center" });
  }
}

/** As barras do resumo da tela. A média baixa tem cor e também o rótulo escrito. */
function constructBars(doc: jsPDF, constructs: RoundReport["sections"], y: number) {
  const left = MARGIN + 84;
  const width = 70;
  const rowHeight = 7;
  const top = ensureSpace(doc, y, constructs.length * rowHeight + 8);

  constructs.forEach((section, index) => {
    const row = top + index * rowHeight;
    doc
      .setFont("helvetica", "normal")
      .setFontSize(8.5)
      .setTextColor(...INK);
    doc.text(pdfText(constructLabel(section)), MARGIN, row + 3);
    doc.setFillColor(...TRACK).rect(left, row, width, 3.6, "F");
    if (!section.construct) return;

    const { mean } = section.construct;
    const isLow = mean < MEAN_THRESHOLD;
    doc
      .setFillColor(...(isLow ? CHART_LOW : BRAND))
      .rect(left, row, (scalePercent(mean) / 100) * width, 3.6, "F");
    doc.setFont("helvetica", "bold").text(formatNumber(mean), left + width + 3, row + 3);
    if (isLow) {
      doc
        .setFont("helvetica", "normal")
        .setFontSize(7)
        .setTextColor(...WARNING);
      doc.text("Abaixo de 3,5", left + width + 11, row + 3);
    }
  });

  const axis = top + constructs.length * rowHeight + 1;
  scaleAxis(doc, left, width, axis);
  return axis + 2;
}

function groupTable(doc: jsPDF, name: string, comparison: GroupComparison, y: number) {
  autoTable(doc, {
    ...tableStyles,
    startY: ensureSpace(doc, y, 24),
    head: [[name, "Respostas", ...comparison.constructs.map(({ key }) => key)]],
    columnStyles: { 0: { cellWidth: 52 } },
    body: comparison.groups.map((group) => [
      group.label,
      group.respondents,
      ...group.means.map((mean) =>
        mean === null
          ? "-"
          : {
              content: formatNumber(mean),
              styles:
                mean < MEAN_THRESHOLD
                  ? { fillColor: WARNING_SOFT, textColor: WARNING, fontStyle: "bold" as const }
                  : {},
            },
      ),
    ]),
  });
  return nextY(doc, 6);
}

const PLOT_WIDTH = 104;
const COLUMN_HEIGHT = 11;
const PLOT_HEIGHT = COLUMN_HEIGHT + 10;

/** Quantos professores em cada faixa de meio ponto, como no detalhamento da tela. */
function distribution(doc: jsPDF, values: number[], y: number) {
  const left = MARGIN + 2;
  const baseline = y + COLUMN_HEIGHT + 4;
  const ranges = countByRange(values);
  const highest = Math.max(...ranges.map(({ count }) => count));
  const columnWidth = PLOT_WIDTH / ranges.length;

  ranges.forEach(({ count, isLow }, index) => {
    const x = left + index * columnWidth;
    if (count === 0) return;
    const height = (count / highest) * COLUMN_HEIGHT;
    doc
      .setFillColor(...(isLow ? CHART_LOW : BRAND))
      .rect(x + 0.3, baseline - height, columnWidth - 0.6, height, "F");
    doc
      .setFont("helvetica", "bold")
      .setFontSize(8)
      .setTextColor(...INK);
    doc.text(String(count), x + columnWidth / 2, baseline - height - 1, { align: "center" });
  });
  doc
    .setDrawColor(...LINE)
    .setLineWidth(0.2)
    .line(left, baseline, left + PLOT_WIDTH, baseline);
  scaleAxis(doc, left, PLOT_WIDTH, baseline + 3.5, RANGE_EDGES);
  return y + PLOT_HEIGHT;
}

const DETAIL_COLUMNS = [30, 24, 64, 64];
const DETAIL_FONT_SIZE = 7.5;
const DETAIL_PADDING = 1;

/** A altura da tabela de uma questão, para saber antes se ela cabe no resto da página. */
function detailTableHeight(doc: jsPDF, rows: string[][]) {
  const lineHeight = (DETAIL_FONT_SIZE * 1.15) / doc.internal.scaleFactor;
  // Em negrito o texto ocupa mais, e assim a conta nunca fica abaixo do que a tabela usa.
  doc.setFont("helvetica", "bold").setFontSize(DETAIL_FONT_SIZE);
  const heights = rows.map((row) => {
    const lineCounts = row.map((cell, index) => {
      const width = (DETAIL_COLUMNS[index] ?? 0) - DETAIL_PADDING * 2;
      return (doc.splitTextToSize(pdfText(cell), width) as string[]).length;
    });
    return Math.max(...lineCounts) * lineHeight + DETAIL_PADDING * 2;
  });
  return heights.reduce((total, height) => total + height, lineHeight + DETAIL_PADDING * 2);
}

function questionDetail(doc: jsPDF, question: QuestionResult, y: number) {
  const pageWidth = doc.internal.pageSize.getWidth() - MARGIN * 2;
  doc.setFont("helvetica", "bold").setFontSize(9.5);
  const title = doc.splitTextToSize(pdfText(question.text), pageWidth) as string[];
  const { statistics } = question;
  const hasPlot = question.values.length > 1;
  const rows = question.readings.map(({ name, value, interpretation, suggestion }) => [
    name,
    value,
    interpretation,
    suggestion,
  ]);

  // O enunciado, o gráfico e a tabela ficam juntos na mesma página.
  const detailHeight = statistics
    ? (hasPlot ? PLOT_HEIGHT : 0) + 1 + detailTableHeight(doc, rows)
    : 8;
  let top = ensureSpace(doc, y, title.length * 4.5 + detailHeight);
  doc
    .setFont("helvetica", "bold")
    .setFontSize(9.5)
    .setTextColor(...INK);
  doc.text(title, MARGIN, top);
  top += title.length * 4.5;
  if (!statistics) return lines(doc, ["Sem respostas."], top + 1, 9);

  if (hasPlot) top = distribution(doc, question.values, top);
  autoTable(doc, {
    ...tableStyles,
    startY: top + 1,
    styles: { ...tableStyles.styles, fontSize: DETAIL_FONT_SIZE, cellPadding: DETAIL_PADDING },
    head: [["Métrica", "Valor", "Interpretação", "Sugestão"]],
    columnStyles: Object.fromEntries(
      DETAIL_COLUMNS.map((cellWidth, index) => [
        index,
        index === 1 ? { cellWidth, fontStyle: "bold" as const } : { cellWidth },
      ]),
    ),
    rowPageBreak: "avoid",
    body: rows,
  });
  return nextY(doc, 8);
}

/**
 * Segue o relatório em PDF do sistema aprovado (Figura A.13 do artigo): as tabelas por dimensão são as
 * mesmas. Antes delas vem o resumo da tela e, depois, o detalhamento de cada questão.
 */
export function roundReportPdf(report: RoundReport, filterLabel: string | null) {
  const doc = newDocument();

  doc
    .setFont("helvetica", "bold")
    .setFontSize(18)
    .setTextColor(...INK);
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

  const { items, total } = report.priorities;
  y = heading(doc, "Por onde começar", y + 6);
  if (items.length === 0) {
    y = lines(doc, [NO_PRIORITIES], y + 3, 9);
  } else {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [["", "Questão", "Construto", "Motivo"]],
      columnStyles: { 0: { cellWidth: 8 }, 1: { fontStyle: "bold" }, 2: { cellWidth: 44 } },
      body: items.map((item, index) => [
        index + 1,
        item.text,
        constructLabel(item.section),
        item.reasons.join(" "),
      ]),
    });
    const count = total > items.length ? `Ao todo, ${total} questões pedem atenção. ` : "";
    y = lines(doc, [`${count}${PRIORITIES_RULE}`], nextY(doc, 6), 8.5);
  }

  const constructs = report.sections.filter((section) => section.kind === "CONSTRUCT");
  y = heading(doc, "Dimensões do TPACK", y + 6);
  y = constructBars(doc, constructs, y + 2);
  if (report.summary.length > 0) y = lines(doc, report.summary, y + 5, 9);

  if (report.byArea || report.byStage) {
    y = heading(doc, "Grupos lado a lado", y + 6);
    y = lines(doc, ["Nota média de cada grupo, por construto."], y + 3, 9);
    if (report.byArea) y = groupTable(doc, "Área", report.byArea, y);
    if (report.byStage) y = groupTable(doc, "Etapa", report.byStage, y);
  }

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
  y = nextY(doc, 0);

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

  doc.addPage();
  y = heading(doc, "Como ler as métricas", 20);
  autoTable(doc, {
    ...tableStyles,
    startY: y,
    head: [["Métrica", "O que é", "Quando pede atenção"]],
    body: Object.values(METRIC_TEXTS).map(({ name, definition, attention }) => [
      name,
      definition,
      attention,
    ]),
  });
  // O respiro separa a explicação do primeiro título.
  y =
    lines(
      doc,
      [
        `Os gráficos do detalhamento mostram ${DISTRIBUTION_LEGEND}`,
        ...(report.sections.some(constructSuggestion) ? [CONSTRUCT_SUGGESTION_SOURCE] : []),
      ],
      nextY(doc, 6),
      9,
    ) + 5;

  for (const section of report.sections) {
    const suggestion = constructSuggestion(section);
    const needed = suggestion ? 98 : 85;
    y =
      heading(doc, `Detalhamento: ${constructLabel(section)}`, ensureSpace(doc, y + 2, needed)) + 4;
    if (suggestion) y = lines(doc, [`${CONSTRUCT_SUGGESTION_LABEL} ${suggestion}`], y, 9) + 3;
    for (const question of section.questions) y = questionDetail(doc, question, y);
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

  doc
    .setFont("helvetica", "bold")
    .setFontSize(18)
    .setTextColor(...INK);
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
