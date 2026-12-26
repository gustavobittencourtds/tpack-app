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
import { findPriorities } from "./priorities";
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
  /** Uma resposta por professor, para o gráfico de distribuição. */
  values: number[];
  statistics: Statistics | null;
  readings: MetricReading[];
}

export interface SectionResult {
  id: string;
  key: string;
  title: string;
  kind: SectionKind;
  questions: QuestionResult[];
  /** A nota de cada professor no construto. */
  scores: number[];
  /** Estatísticas das notas dos professores no construto. */
  construct: Statistics | null;
}

function buildSections(sections: InstrumentSection[], respondents: AnswerMap[]): SectionResult[] {
  return sections
    .filter((section) => section.kind !== "CLOSING")
    .map((section) => {
      const scores = respondents.flatMap((answers) => {
        const score = average(scaleValues(section, answers));
        return score === null ? [] : [score];
      });
      return {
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
              values,
              statistics,
              readings: statistics ? interpret(statistics) : [],
            };
          }),
        scores,
        construct: summarize(scores),
      };
    });
}

export interface GroupComparison {
  constructs: { key: string; title: string }[];
  /** A nota média do grupo em cada construto, na ordem de `constructs`. */
  groups: { label: string; respondents: number; means: (number | null)[] }[];
}

/** Notas por área ou por etapa, lado a lado. Só faz sentido com dois grupos ou mais. */
function compareGroups<Key extends string>(
  sections: InstrumentSection[],
  respondents: { group: Key | null; answers: AnswerMap }[],
  labels: Record<Key, string>,
): GroupComparison | null {
  const constructs = sections.filter((section) => section.kind === "CONSTRUCT");
  const groupOf = (key: Key | null, label: string) => {
    const members = respondents.filter(({ group }) => group === key);
    return {
      label,
      respondents: members.length,
      means: constructs.map((section) =>
        average(
          members.flatMap(({ answers }) => {
            const score = average(scaleValues(section, answers));
            return score === null ? [] : [score];
          }),
        ),
      ),
    };
  };

  const informed = (Object.keys(labels) as Key[])
    .map((key) => groupOf(key, labels[key]))
    .filter((group) => group.respondents > 0);
  if (informed.length < 2) return null;

  const unknown = groupOf(null, "Não informada");
  return {
    constructs: constructs.map(({ key, title }) => ({ key, title })),
    groups: unknown.respondents > 0 ? [...informed, unknown] : informed,
  };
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
  const answered = filtered.map((invitation) => ({
    area: invitation.area,
    stage: invitation.stage,
    answers: toAnswerMap(invitation.submissions[0]?.answers ?? []),
  }));

  const commentIds = new Set(
    sections
      .filter((section) => section.kind === "CLOSING")
      .flatMap((section) => section.questions.map((question) => question.id)),
  );
  const comments = filtered
    .flatMap((invitation) => invitation.submissions[0]?.answers ?? [])
    .filter((answer) => commentIds.has(answer.questionId) && answer.textValue)
    .map((answer) => String(answer.textValue));

  const results = buildSections(
    sections,
    answered.map(({ answers }) => answers),
  );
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
    priorities: findPriorities(results),
    byArea: compareGroups(
      sections,
      answered.map(({ area, answers }) => ({ group: area, answers })),
      TEACHER_AREAS,
    ),
    byStage: compareGroups(
      sections,
      answered.map(({ stage, answers }) => ({ group: stage, answers })),
      TEACHING_STAGES,
    ),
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
        id: true,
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
      section: { key: section.key, title: section.title, kind: section.kind },
    })),
  );

  const rows = invitations
    .map((invitation) => {
      const submission = invitation.submissions[0];
      return {
        invitationId: invitation.id,
        teacherName: invitation.teacher?.name ?? "Professor excluído",
        teacherEmail: invitation.teacher?.email ?? "",
        area: invitation.area ? TEACHER_AREAS[invitation.area] : "",
        stage: invitation.stage ? TEACHING_STAGES[invitation.stage] : "",
        submittedAt: submission?.submittedAt ?? null,
        answers: toAnswerMap(submission?.answers ?? []),
      };
    })
    .sort((a, b) => a.teacherName.localeCompare(b.teacherName, "pt-BR"));

  return { roundId: round.id, number: round.number, label: roundLabel(round), questions, rows };
}

export type RoundAnswersTable = NonNullable<Awaited<ReturnType<typeof getRoundAnswersTable>>>;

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

/**
 * Notas por construto lado a lado. A diferença é da última rodada escolhida para a primeira. Com
 * `sameTeachers`, só conta quem respondeu a todas: sem isso, a média pode mudar só porque outras
 * pessoas responderam.
 */
export async function compareRounds(
  schoolId: string,
  roundIds: string[],
  { sameTeachers = false }: { sameTeachers?: boolean } = {},
) {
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
          // Vazio quando o professor foi excluído: não há como saber se é a mesma pessoa.
          teacher: { select: { id: true, name: true } },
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

  const loaded = await Promise.all(
    rounds.map(async (round) => ({
      id: round.id,
      label: roundLabel(round),
      shortLabel: `Rodada ${round.number}`,
      sections: await loadSections(round.instrumentId),
      respondents: round.invitations.flatMap(({ teacher, submissions }) =>
        submissions.map((submission) => ({ teacher, answers: toAnswerMap(submission.answers) })),
      ),
    })),
  );

  const teachers = new Map(
    loaded.flatMap(({ respondents }) =>
      respondents.flatMap(({ teacher }) => (teacher ? [[teacher.id, teacher] as const] : [])),
    ),
  );
  const common = [...teachers.values()]
    .filter(({ id }) =>
      loaded.every(({ respondents }) => respondents.some(({ teacher }) => teacher?.id === id)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const commonIds = new Set(common.map(({ id }) => id));
  const hasSameGroup = loaded.every(({ respondents }) => respondents.length === common.length);

  const results = loaded.map((round) => {
    const respondents = sameTeachers
      ? round.respondents.filter(({ teacher }) => teacher && commonIds.has(teacher.id))
      : round.respondents;
    return {
      id: round.id,
      label: round.label,
      shortLabel: round.shortLabel,
      respondents: respondents.length,
      sections: buildSections(
        round.sections,
        respondents.map(({ answers }) => answers),
      ).filter((section) => section.kind === "CONSTRUCT"),
    };
  });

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

  /** A nota de cada professor em um construto, nas rodadas escolhidas. */
  const evolutionOf = (constructKey: string) =>
    common.flatMap((teacher) => {
      const values = loaded.flatMap(({ sections, respondents }) => {
        const section = sections.find(({ key }) => key === constructKey);
        const answers = respondents.find((item) => item.teacher?.id === teacher.id)?.answers;
        const score = section && answers ? average(scaleValues(section, answers)) : null;
        return score === null ? [] : [score];
      });
      return values.length === loaded.length ? [{ ...teacher, values }] : [];
    });

  return {
    rounds: results.map(({ id, label, shortLabel, respondents }) => ({
      id,
      label,
      shortLabel,
      respondents,
    })),
    constructs,
    commonTeachers: common.length,
    hasSameGroup,
    evolution: Object.fromEntries(constructs.map(({ key }) => [key, evolutionOf(key)])),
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
