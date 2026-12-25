import { db } from "@/lib/db";
import { effectiveRoundStatus, responseStatus, roundLabel } from "@/modules/rounds/status";
import {
  TEACHER_AREAS,
  TEACHING_STAGES,
  type TeacherAreaKey,
  type TeachingStageKey,
} from "@/modules/teachers/options";
import { REPORT_TITLES } from "./constructs";
import { interpret, type MetricReading } from "./interpretation";
import { average, formatNumber, summarize, type Statistics } from "./statistics";

// Toda função exige schoolId, que vem de requireManager() e nunca do navegador. Só o último
// preenchimento enviado de cada convite entra nas estatísticas.

type SectionKind = "CONSTRUCT" | "COMPLEMENTARY" | "CLOSING";

interface InstrumentSection {
  id: string;
  key: string;
  title: string;
  kind: SectionKind;
  questions: { id: string; type: "SCALE" | "TEXT"; text: string; position: number }[];
}

async function loadSections(instrumentId: string): Promise<InstrumentSection[]> {
  const sections = await db.instrumentSection.findMany({
    where: { instrumentId },
    orderBy: { position: "asc" },
    select: {
      id: true,
      key: true,
      title: true,
      kind: true,
      questions: {
        orderBy: { position: "asc" },
        select: { id: true, type: true, text: true, position: true },
      },
    },
  });
  return sections.map((section) => ({
    ...section,
    title: REPORT_TITLES[section.key] ?? section.title,
  }));
}

type AnswerMap = Map<string, { scale: number | null; text: string | null }>;

function toAnswerMap(
  answers: { questionId: string; scaleValue: unknown; textValue: string | null }[],
): AnswerMap {
  return new Map(
    answers.map((answer) => [
      answer.questionId,
      {
        scale: answer.scaleValue === null ? null : Number(String(answer.scaleValue)),
        text: answer.textValue,
      },
    ]),
  );
}

function scaleValues(section: InstrumentSection, answers: AnswerMap) {
  return section.questions.flatMap((question) => {
    const value = answers.get(question.id)?.scale;
    return value === null || value === undefined ? [] : [value];
  });
}

export interface QuestionResult {
  id: string;
  text: string;
  statistics: Statistics | null;
  readings: MetricReading[];
}

export interface SectionResult {
  id: string;
  key: string;
  title: string;
  kind: SectionKind;
  questions: QuestionResult[];
  /** Estatísticas das notas dos professores no construto. */
  construct: Statistics | null;
}

function buildSections(sections: InstrumentSection[], respondents: AnswerMap[]): SectionResult[] {
  return sections
    .filter((section) => section.kind !== "CLOSING")
    .map((section) => ({
      id: section.id,
      key: section.key,
      title: section.title,
      kind: section.kind,
      questions: section.questions
        .filter((question) => question.type === "SCALE")
        .map((question) => {
          const values = respondents.flatMap((answers) => {
            const value = answers.get(question.id)?.scale;
            return value === null || value === undefined ? [] : [value];
          });
          const statistics = summarize(values);
          return {
            id: question.id,
            text: question.text,
            statistics,
            readings: statistics ? interpret(statistics) : [],
          };
        }),
      construct: summarize(
        respondents.flatMap((answers) => {
          const score = average(scaleValues(section, answers));
          return score === null ? [] : [score];
        }),
      ),
    }));
}

const titleList = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/**
 * Aponta os construtos mais altos, os mais baixos e onde o grupo diverge, sem classificá-los.
 * O empate vale pelo número exibido: a tela não pode mostrar dois valores iguais e citar só um.
 */
export function describeConstructs(sections: SectionResult[]) {
  const constructs = sections.filter(
    (section): section is SectionResult & { construct: Statistics } =>
      section.kind === "CONSTRUCT" && section.construct !== null,
  );
  if (constructs.length < 2) return [];

  const withValue = (metric: "mean" | "standardDeviation", value: string) =>
    titleList.format(
      constructs
        .filter(({ construct }) => formatNumber(construct[metric]) === value)
        .map(({ title }) => title),
    );
  const means = constructs.map(({ construct }) => construct.mean);
  const highest = formatNumber(Math.max(...means));
  const lowest = formatNumber(Math.min(...means));
  const deviations = constructs.map(({ construct }) => construct.standardDeviation);
  const divergence = formatNumber(Math.max(...deviations));

  const summary =
    highest === lowest
      ? [`Todos os construtos têm a mesma média (${highest}).`]
      : [
          `Maior média: ${withValue("mean", highest)} (${highest}).`,
          `Menor média: ${withValue("mean", lowest)} (${lowest}).`,
        ];
  // Com uma só resposta, ou com todas iguais, não há divergência para apontar.
  if (divergence !== formatNumber(0)) {
    summary.push(
      divergence === formatNumber(Math.min(...deviations))
        ? `A divergência entre os professores é a mesma em todos os construtos (desvio padrão de ${divergence}).`
        : `Maior divergência entre os professores: ${withValue("standardDeviation", divergence)} (desvio padrão de ${divergence}).`,
    );
  }
  return summary;
}

export interface ReportFilters {
  area?: TeacherAreaKey | null;
  stage?: TeachingStageKey | null;
}

export async function getRoundReport(
  schoolId: string,
  roundId: string,
  filters: ReportFilters = {},
) {
  const round = await db.round.findFirst({
    where: { id: roundId, schoolId, status: { not: "DRAFT" } },
    include: { school: { select: { name: true } } },
  });
  if (!round) return null;

  const [sections, invitations] = await Promise.all([
    loadSections(round.instrumentId),
    db.invitation.findMany({
      where: { roundId, schoolId },
      select: {
        cancelledAt: true,
        area: true,
        stage: true,
        submissions: {
          where: { status: "SUBMITTED" },
          select: {
            submittedAt: true,
            answers: { select: { questionId: true, scaleValue: true, textValue: true } },
          },
        },
      },
    }),
  ]);

  const invited = invitations.filter((invitation) => !invitation.cancelledAt).length;
  const respondents = invitations.filter((invitation) => invitation.submissions.length > 0);
  const filtered = respondents.filter(
    (invitation) =>
      (!filters.area || invitation.area === filters.area) &&
      (!filters.stage || invitation.stage === filters.stage),
  );
  const answerMaps = filtered.map((invitation) =>
    toAnswerMap(invitation.submissions[0]?.answers ?? []),
  );

  const commentIds = new Set(
    sections
      .filter((section) => section.kind === "CLOSING")
      .flatMap((section) => section.questions.map((question) => question.id)),
  );
  const comments = filtered
    .flatMap((invitation) => invitation.submissions[0]?.answers ?? [])
    .filter((answer) => commentIds.has(answer.questionId) && answer.textValue)
    .map((answer) => String(answer.textValue));

  const results = buildSections(sections, answerMaps);
  const areas = [...new Set(respondents.flatMap((item) => (item.area ? [item.area] : [])))];
  const stages = [...new Set(respondents.flatMap((item) => (item.stage ? [item.stage] : [])))];

  return {
    id: round.id,
    label: roundLabel(round),
    schoolName: round.school.name,
    openedAt: round.openedAt,
    closesAt: round.closesAt,
    effectiveStatus: effectiveRoundStatus(round),
    invited,
    answered: respondents.length,
    responseRate: invited ? Math.round((respondents.length / invited) * 100) : 0,
    filteredCount: filtered.length,
    filters: {
      area: filters.area ?? null,
      stage: filters.stage ?? null,
      areaOptions: areas.map((key) => ({ value: key, label: TEACHER_AREAS[key] })),
      stageOptions: stages.map((key) => ({ value: key, label: TEACHING_STAGES[key] })),
    },
    sections: results,
    summary: describeConstructs(results),
    comments,
  };
}

export type RoundReport = NonNullable<Awaited<ReturnType<typeof getRoundReport>>>;

/** Tabela de respostas por professor, para exportação. */
export async function getRoundAnswersTable(schoolId: string, roundId: string) {
  const round = await db.round.findFirst({
    where: { id: roundId, schoolId, status: { not: "DRAFT" } },
  });
  if (!round) return null;

  const [sections, invitations] = await Promise.all([
    loadSections(round.instrumentId),
    db.invitation.findMany({
      where: { roundId, schoolId, submissions: { some: { status: "SUBMITTED" } } },
      select: {
        area: true,
        stage: true,
        teacher: { select: { name: true, email: true } },
        submissions: {
          where: { status: "SUBMITTED" },
          select: {
            submittedAt: true,
            answers: { select: { questionId: true, scaleValue: true, textValue: true } },
          },
        },
      },
    }),
  ]);

  const questions = sections.flatMap((section) =>
    section.questions.map((question) => ({
      ...question,
      code: `${section.key}${question.position}`,
    })),
  );

  const rows = invitations
    .map((invitation) => {
      const submission = invitation.submissions[0];
      return {
        teacherName: invitation.teacher?.name ?? "Professor excluído",
        teacherEmail: invitation.teacher?.email ?? "",
        area: invitation.area ? TEACHER_AREAS[invitation.area] : "",
        stage: invitation.stage ? TEACHING_STAGES[invitation.stage] : "",
        submittedAt: submission?.submittedAt ?? null,
        answers: toAnswerMap(submission?.answers ?? []),
      };
    })
    .sort((a, b) => a.teacherName.localeCompare(b.teacherName, "pt-BR"));

  return { label: roundLabel(round), questions, rows };
}

export async function listComparableRounds(schoolId: string) {
  const rounds = await db.round.findMany({
    where: {
      schoolId,
      status: { not: "DRAFT" },
      invitations: { some: { submissions: { some: { status: "SUBMITTED" } } } },
    },
    orderBy: [{ number: "asc" }],
    select: { id: true, number: true, title: true },
  });
  return rounds.map((round) => ({ id: round.id, label: roundLabel(round) }));
}

/** Notas por construto lado a lado. A diferença é da última rodada escolhida para a primeira. */
export async function compareRounds(schoolId: string, roundIds: string[]) {
  const rounds = await db.round.findMany({
    where: { id: { in: roundIds }, schoolId, status: { not: "DRAFT" } },
    orderBy: [{ number: "asc" }],
    select: {
      id: true,
      number: true,
      title: true,
      instrumentId: true,
      invitations: {
        select: {
          submissions: {
            where: { status: "SUBMITTED" },
            select: {
              answers: { select: { questionId: true, scaleValue: true, textValue: true } },
            },
          },
        },
      },
    },
  });

  const results = await Promise.all(
    rounds.map(async (round) => {
      const sections = await loadSections(round.instrumentId);
      const respondents = round.invitations.flatMap((invitation) =>
        invitation.submissions.map((submission) => toAnswerMap(submission.answers)),
      );
      return {
        id: round.id,
        label: roundLabel(round),
        respondents: respondents.length,
        sections: buildSections(sections, respondents).filter(
          (section) => section.kind === "CONSTRUCT",
        ),
      };
    }),
  );

  const constructs = (results[0]?.sections ?? []).map(({ key, title }) => {
    const values = results.map(
      (round) => round.sections.find((section) => section.key === key)?.construct?.mean ?? null,
    );
    const first = values[0];
    const last = values.at(-1);
    return {
      key,
      title,
      values,
      difference:
        values.length > 1 &&
        first !== null &&
        first !== undefined &&
        last !== null &&
        last !== undefined
          ? last - first
          : null,
    };
  });

  return {
    rounds: results.map(({ id, label, respondents }) => ({ id, label, respondents })),
    constructs,
  };
}

export interface SubmissionView {
  id: string;
  status: "SUBMITTED" | "SUPERSEDED";
  submittedAt: Date | null;
  sections: {
    key: string;
    title: string;
    kind: SectionKind;
    score: number | null;
    answers: { questionId: string; text: string; value: string }[];
  }[];
}

/** Rodadas do professor, com as notas por construto e as respostas de cada envio. */
export async function getTeacherHistory(schoolId: string, teacherId: string) {
  const teacher = await db.teacher.findFirst({ where: { id: teacherId, schoolId } });
  if (!teacher) return null;

  const invitations = await db.invitation.findMany({
    where: { teacherId, schoolId, round: { status: { not: "DRAFT" } } },
    orderBy: { round: { createdAt: "desc" } },
    select: {
      cancelledAt: true,
      reopenedAt: true,
      round: {
        select: { id: true, number: true, title: true, closesAt: true, instrumentId: true },
      },
      submissions: {
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          status: true,
          submittedAt: true,
          answers: { select: { questionId: true, scaleValue: true, textValue: true } },
        },
      },
    },
  });

  const sectionsByInstrument = new Map<string, InstrumentSection[]>();
  for (const { round } of invitations) {
    if (!sectionsByInstrument.has(round.instrumentId)) {
      sectionsByInstrument.set(round.instrumentId, await loadSections(round.instrumentId));
    }
  }

  const rounds = invitations.map((invitation) => {
    const sections = sectionsByInstrument.get(invitation.round.instrumentId) ?? [];
    const sent = invitation.submissions.filter(
      (submission): submission is typeof submission & { status: "SUBMITTED" | "SUPERSEDED" } =>
        submission.status !== "DRAFT",
    );

    const views: SubmissionView[] = sent.map((submission) => {
      const answers = toAnswerMap(submission.answers);
      return {
        id: submission.id,
        status: submission.status,
        submittedAt: submission.submittedAt,
        sections: sections.map((section) => ({
          key: section.key,
          title: section.title,
          kind: section.kind,
          score: section.kind === "CONSTRUCT" ? average(scaleValues(section, answers)) : null,
          answers: section.questions.flatMap((question) => {
            const answer = answers.get(question.id);
            if (!answer) return [];
            const value =
              answer.scale !== null ? formatNumber(answer.scale, 1) : String(answer.text ?? "");
            return [{ questionId: question.id, text: question.text, value }];
          }),
        })),
      };
    });

    return {
      roundId: invitation.round.id,
      label: roundLabel(invitation.round),
      closesAt: invitation.round.closesAt,
      response: responseStatus(invitation),
      current: views.find((view) => view.status === "SUBMITTED") ?? null,
      previous: views.filter((view) => view.status === "SUPERSEDED"),
    };
  });

  return {
    teacher: {
      id: teacher.id,
      name: teacher.name,
      email: teacher.email,
      area: teacher.area ? TEACHER_AREAS[teacher.area] : null,
      stage: teacher.stage ? TEACHING_STAGES[teacher.stage] : null,
      isArchived: Boolean(teacher.archivedAt),
    },
    rounds,
  };
}

export type TeacherHistory = NonNullable<Awaited<ReturnType<typeof getTeacherHistory>>>;
