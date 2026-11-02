import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { ParsedRow } from "./csv";
import type { TeacherInput } from "./schemas";

export const TEACHERS_PER_PAGE = 30;

const DUPLICATE_EMAIL_MESSAGE = "Já existe um professor com este e-mail nesta escola.";
const NOT_FOUND_MESSAGE = "Professor não encontrado.";

// Toda função exige schoolId, que vem de requireManager() e nunca do navegador.

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function notFound() {
  return new AppError("TEACHER_NOT_FOUND", NOT_FOUND_MESSAGE);
}

interface ListTeachersOptions {
  archived?: boolean;
  search?: string;
  page?: number;
}

export async function listTeachers(
  schoolId: string,
  { archived = false, search = "", page = 1 }: ListTeachersOptions = {},
) {
  const term = search.trim();
  const where: Prisma.TeacherWhereInput = {
    schoolId,
    archivedAt: archived ? { not: null } : null,
    ...(term && {
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
      ],
    }),
  };

  const [teachers, total] = await Promise.all([
    db.teacher.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * TEACHERS_PER_PAGE,
      take: TEACHERS_PER_PAGE,
    }),
    db.teacher.count({ where }),
  ]);

  return { teachers, total, pageCount: Math.max(1, Math.ceil(total / TEACHERS_PER_PAGE)) };
}

export async function getTeacher(schoolId: string, teacherId: string) {
  return db.teacher.findFirst({ where: { id: teacherId, schoolId } });
}

export async function createTeacher(schoolId: string, actorUserId: string, input: TeacherInput) {
  try {
    return await db.$transaction(async (tx) => {
      const teacher = await tx.teacher.create({ data: { ...input, schoolId } });
      await tx.auditLog.create({
        data: {
          action: "TEACHER_CREATED",
          actorUserId,
          schoolId,
          metadata: { teacherId: teacher.id },
        },
      });
      return teacher;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("TEACHER_DUPLICATE", DUPLICATE_EMAIL_MESSAGE);
    throw error;
  }
}

export async function updateTeacher(schoolId: string, teacherId: string, input: TeacherInput) {
  try {
    const { count } = await db.teacher.updateMany({
      where: { id: teacherId, schoolId },
      data: input,
    });
    if (count === 0) throw notFound();
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("TEACHER_DUPLICATE", DUPLICATE_EMAIL_MESSAGE);
    throw error;
  }
}

export async function archiveTeacher(schoolId: string, actorUserId: string, teacherId: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.teacher.updateMany({
      where: { id: teacherId, schoolId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (count === 0) throw notFound();
    await tx.auditLog.create({
      data: { action: "TEACHER_ARCHIVED", actorUserId, schoolId, metadata: { teacherId } },
    });
  });
}

export async function restoreTeacher(schoolId: string, actorUserId: string, teacherId: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.teacher.updateMany({
      where: { id: teacherId, schoolId, archivedAt: { not: null } },
      data: { archivedAt: null },
    });
    if (count === 0) throw notFound();
    await tx.auditLog.create({
      data: { action: "TEACHER_RESTORED", actorUserId, schoolId, metadata: { teacherId } },
    });
  });
}

/**
 * Remove os dados pessoais de vez. Só vale para quem já foi arquivado, para não haver exclusão
 * acidental. Respostas enviadas continuam nos agregados, sem nada que identifique a pessoa. Área
 * e etapa também saem, porque em grupos pequenos poderiam identificá-la. O registro de auditoria
 * guarda só o identificador, nunca nome ou e-mail.
 */
export async function deleteTeacher(schoolId: string, actorUserId: string, teacherId: string) {
  await db.$transaction(async (tx) => {
    const teacher = await tx.teacher.findFirst({
      where: { id: teacherId, schoolId, archivedAt: { not: null } },
      select: { id: true },
    });
    if (!teacher) throw notFound();

    const invitations = await tx.invitation.findMany({
      where: { teacherId, schoolId },
      select: {
        id: true,
        submissions: {
          where: { status: { in: ["SUBMITTED", "SUPERSEDED"] } },
          select: { id: true },
          take: 1,
        },
      },
    });
    const answered = invitations.filter((invitation) => invitation.submissions.length > 0);
    const answeredIds = answered.map((invitation) => invitation.id);
    const unansweredIds = invitations
      .filter((invitation) => invitation.submissions.length === 0)
      .map((invitation) => invitation.id);

    await tx.invitation.deleteMany({ where: { id: { in: unansweredIds } } });
    // O e-mail do professor também fica registrado na fila, e os rascunhos não entram no relatório.
    await tx.emailOutbox.deleteMany({ where: { invitationId: { in: answeredIds } } });
    await tx.submission.deleteMany({
      where: { invitationId: { in: answeredIds }, status: "DRAFT" },
    });
    await tx.invitation.updateMany({
      where: { id: { in: answeredIds } },
      data: { teacherId: null, area: null, stage: null, reopenedAt: null },
    });

    await tx.teacher.delete({ where: { id: teacherId } });
    await tx.auditLog.create({
      data: { action: "TEACHER_DELETED", actorUserId, schoolId, metadata: { teacherId } },
    });
  });
}

export interface ImportPreviewRow extends Omit<ParsedRow, "status" | "data"> {
  status: ParsedRow["status"] | "existing";
}

export interface ImportPreview {
  newCount: number;
  existingCount: number;
  invalidCount: number;
  rows: ImportPreviewRow[];
}

/** Só consulta: nada é gravado até a confirmação. */
export async function previewTeacherImport(
  schoolId: string,
  rows: ParsedRow[],
): Promise<ImportPreview> {
  const emails = rows.flatMap((row) => (row.data ? [row.data.email] : []));
  const existing = await db.teacher.findMany({
    where: { schoolId, email: { in: emails } },
    select: { email: true },
  });
  const existingEmails = new Set(existing.map((teacher) => teacher.email));

  const previewRows = rows.map(({ data, ...row }): ImportPreviewRow => {
    if (data && existingEmails.has(data.email)) {
      return { ...row, status: "existing", issues: ["Já cadastrado nesta escola."] };
    }
    return row;
  });

  const countByStatus = (status: ImportPreviewRow["status"]) =>
    previewRows.filter((row) => row.status === status).length;

  return {
    newCount: countByStatus("valid"),
    existingCount: countByStatus("existing"),
    invalidCount: countByStatus("invalid") + countByStatus("duplicateInFile"),
    rows: previewRows,
  };
}

export async function importTeachers(schoolId: string, actorUserId: string, rows: ParsedRow[]) {
  const valid = rows.flatMap((row) => (row.data ? [row.data] : []));

  return db.$transaction(async (tx) => {
    // skipDuplicates cobre quem foi cadastrado entre a prévia e a confirmação.
    const { count: created } = await tx.teacher.createMany({
      data: valid.map((teacher) => ({ ...teacher, schoolId })),
      skipDuplicates: true,
    });
    const ignored = rows.length - created;
    await tx.auditLog.create({
      data: { action: "TEACHERS_IMPORTED", actorUserId, schoolId, metadata: { created, ignored } },
    });
    return { created, ignored };
  });
}
