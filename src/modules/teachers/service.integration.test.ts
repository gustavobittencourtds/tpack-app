import { beforeEach, describe, expect, it } from "vitest";
import { createManager, resetDatabase, testDb } from "@tests/support/factories";
import { parseTeacherCsv } from "./csv";
import type { TeacherInput } from "./schemas";
import {
  archiveTeacher,
  createTeacher,
  deleteTeacher,
  getTeacher,
  importTeachers,
  listTeachers,
  previewTeacherImport,
  restoreTeacher,
  TEACHERS_PER_PAGE,
  updateTeacher,
} from "./service";

const ana: TeacherInput = { name: "Ana Lima", email: "ana@example.com", area: null, stage: null };

async function twoSchools() {
  const a = await createManager();
  const b = await createManager();
  return {
    schoolA: a.school.id,
    userA: a.user.id,
    schoolB: b.school.id,
    userB: b.user.id,
  };
}

function rows(text: string) {
  const result = parseTeacherCsv(text);
  if (!result.ok) throw new Error(result.error);
  return result.rows;
}

describe("professores", () => {
  beforeEach(resetDatabase);

  it("cria e lista, em ordem de nome", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, { ...ana, name: "Zeca", email: "zeca@example.com" });
    await createTeacher(schoolA, userA, ana);

    const { teachers, total } = await listTeachers(schoolA);

    expect(total).toBe(2);
    expect(teachers.map((teacher) => teacher.name)).toEqual(["Ana Lima", "Zeca"]);
  });

  it("recusa e-mail repetido na mesma escola", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, ana);

    await expect(createTeacher(schoolA, userA, ana)).rejects.toThrow("Já existe um professor");
  });

  it("permite o mesmo e-mail em escolas diferentes, com registros separados", async () => {
    const { schoolA, userA, schoolB, userB } = await twoSchools();

    const inA = await createTeacher(schoolA, userA, ana);
    const inB = await createTeacher(schoolB, userB, { ...ana, name: "Ana da Outra Escola" });
    await updateTeacher(schoolA, inA.id, { ...ana, name: "Ana Alterada" });

    expect(inA.id).not.toBe(inB.id);
    expect((await getTeacher(schoolB, inB.id))?.name).toBe("Ana da Outra Escola");
  });

  it("recusa editar para um e-mail já usado na escola", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, ana);
    const other = await createTeacher(schoolA, userA, { ...ana, email: "outro@example.com" });

    await expect(updateTeacher(schoolA, other.id, ana)).rejects.toThrow("Já existe um professor");
  });

  it("busca por nome e e-mail, sem diferenciar maiúsculas", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, ana);
    await createTeacher(schoolA, userA, { ...ana, name: "Bia", email: "bia@escola.org" });

    expect((await listTeachers(schoolA, { search: "LIMA" })).total).toBe(1);
    expect((await listTeachers(schoolA, { search: "escola.org" })).total).toBe(1);
    expect((await listTeachers(schoolA, { search: "inexistente" })).total).toBe(0);
  });

  it("pagina a lista", async () => {
    const { schoolA } = await twoSchools();
    await testDb.teacher.createMany({
      data: Array.from({ length: TEACHERS_PER_PAGE + 1 }, (_, index) => ({
        schoolId: schoolA,
        name: `Pessoa ${String(index).padStart(3, "0")}`,
        email: `p${index}@example.com`,
      })),
    });

    const first = await listTeachers(schoolA);
    const second = await listTeachers(schoolA, { page: 2 });

    expect(first.teachers).toHaveLength(TEACHERS_PER_PAGE);
    expect(first.pageCount).toBe(2);
    expect(second.teachers).toHaveLength(1);
  });

  it("arquiva e restaura, mantendo fora da lista de ativos", async () => {
    const { schoolA, userA } = await twoSchools();
    const teacher = await createTeacher(schoolA, userA, ana);

    await archiveTeacher(schoolA, userA, teacher.id);
    expect((await listTeachers(schoolA)).total).toBe(0);
    expect((await listTeachers(schoolA, { archived: true })).total).toBe(1);

    await restoreTeacher(schoolA, userA, teacher.id);
    expect((await listTeachers(schoolA)).total).toBe(1);
  });

  it("só exclui de vez quem já foi arquivado", async () => {
    const { schoolA, userA } = await twoSchools();
    const teacher = await createTeacher(schoolA, userA, ana);

    await expect(deleteTeacher(schoolA, userA, teacher.id)).rejects.toThrow("não encontrado");
    expect(await getTeacher(schoolA, teacher.id)).not.toBeNull();

    await archiveTeacher(schoolA, userA, teacher.id);
    await deleteTeacher(schoolA, userA, teacher.id);

    expect(await getTeacher(schoolA, teacher.id)).toBeNull();
  });

  it("não guarda nome nem e-mail na auditoria da exclusão", async () => {
    const { schoolA, userA } = await twoSchools();
    const teacher = await createTeacher(schoolA, userA, ana);
    await archiveTeacher(schoolA, userA, teacher.id);
    await deleteTeacher(schoolA, userA, teacher.id);

    const logs = await testDb.auditLog.findMany({ where: { schoolId: schoolA } });

    expect(JSON.stringify(logs)).not.toContain(ana.email);
    expect(JSON.stringify(logs)).not.toContain(ana.name);
    expect(logs.some((log) => log.action === "TEACHER_DELETED")).toBe(true);
  });
});

describe("isolamento entre escolas", () => {
  beforeEach(resetDatabase);

  async function teacherOfOtherSchool() {
    const schools = await twoSchools();
    const teacher = await createTeacher(schools.schoolB, schools.userB, ana);
    return { ...schools, teacher };
  }

  it("não lista professores de outra escola", async () => {
    const { schoolA } = await teacherOfOtherSchool();

    expect((await listTeachers(schoolA)).total).toBe(0);
    expect((await listTeachers(schoolA, { search: "ana" })).total).toBe(0);
  });

  it("não lê professor de outra escola", async () => {
    const { schoolA, teacher } = await teacherOfOtherSchool();

    expect(await getTeacher(schoolA, teacher.id)).toBeNull();
  });

  it("não edita professor de outra escola", async () => {
    const { schoolA, schoolB, teacher } = await teacherOfOtherSchool();

    await expect(updateTeacher(schoolA, teacher.id, { ...ana, name: "Invasão" })).rejects.toThrow(
      "não encontrado",
    );

    expect((await getTeacher(schoolB, teacher.id))?.name).toBe(ana.name);
  });

  it("não arquiva, restaura nem exclui professor de outra escola", async () => {
    const { schoolA, userA, schoolB, userB, teacher } = await teacherOfOtherSchool();

    await expect(archiveTeacher(schoolA, userA, teacher.id)).rejects.toThrow("não encontrado");
    expect((await getTeacher(schoolB, teacher.id))?.archivedAt).toBeNull();

    await archiveTeacher(schoolB, userB, teacher.id);
    await expect(restoreTeacher(schoolA, userA, teacher.id)).rejects.toThrow("não encontrado");
    await expect(deleteTeacher(schoolA, userA, teacher.id)).rejects.toThrow("não encontrado");
    expect((await getTeacher(schoolB, teacher.id))?.archivedAt).not.toBeNull();
  });

  it("não considera e-mails de outra escola como já cadastrados na prévia", async () => {
    const { schoolA } = await teacherOfOtherSchool();

    const preview = await previewTeacherImport(schoolA, rows(`nome,email\nAna Lima,${ana.email}`));

    expect(preview).toMatchObject({ newCount: 1, existingCount: 0 });
  });

  it("não altera outra escola ao importar", async () => {
    const { schoolA, userA, schoolB, teacher } = await teacherOfOtherSchool();

    await importTeachers(schoolA, userA, rows(`nome,email\nOutro Nome,${ana.email}`));

    expect((await getTeacher(schoolB, teacher.id))?.name).toBe(ana.name);
    expect((await listTeachers(schoolA)).total).toBe(1);
  });
});

describe("importação", () => {
  beforeEach(resetDatabase);

  const csv = [
    "nome;email;area;etapa",
    "Ana Lima;ana@example.com;Matemática;Ensino Médio",
    "Bia Souza;bia@example.com;;",
    "X;invalido;;",
    "Ana Repetida;ANA@example.com;;",
    "Carla Dias;carla@example.com;;",
  ].join("\n");

  it("a prévia mostra cada situação e não grava nada", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, {
      ...ana,
      name: "Carla Antiga",
      email: "carla@example.com",
    });

    const preview = await previewTeacherImport(schoolA, rows(csv));

    expect(preview).toMatchObject({ newCount: 2, existingCount: 1, invalidCount: 2 });
    expect(preview.rows.map((row) => row.status)).toEqual([
      "valid",
      "valid",
      "invalid",
      "duplicateInFile",
      "existing",
    ]);
    expect((await listTeachers(schoolA)).total).toBe(1);
  });

  it("importa os válidos, ignora duplicados e não altera quem já existe", async () => {
    const { schoolA, userA } = await twoSchools();
    await createTeacher(schoolA, userA, {
      ...ana,
      name: "Carla Antiga",
      email: "carla@example.com",
    });

    const result = await importTeachers(schoolA, userA, rows(csv));

    expect(result).toEqual({ created: 2, ignored: 3 });
    const { teachers } = await listTeachers(schoolA);
    expect(teachers.map((teacher) => teacher.name)).toEqual([
      "Ana Lima",
      "Bia Souza",
      "Carla Antiga",
    ]);
    expect(teachers[0]).toMatchObject({ area: "MATHEMATICS", stage: "HIGH_SCHOOL" });
  });

  it("não restaura nem duplica quem está arquivado", async () => {
    const { schoolA, userA } = await twoSchools();
    const teacher = await createTeacher(schoolA, userA, ana);
    await archiveTeacher(schoolA, userA, teacher.id);

    const result = await importTeachers(schoolA, userA, rows(`nome,email\nAna,${ana.email}`));

    expect(result.created).toBe(0);
    expect((await listTeachers(schoolA)).total).toBe(0);
  });

  it("importar duas vezes o mesmo arquivo não cria duplicados", async () => {
    const { schoolA, userA } = await twoSchools();

    await importTeachers(schoolA, userA, rows(csv));
    const second = await importTeachers(schoolA, userA, rows(csv));

    expect(second.created).toBe(0);
    expect((await listTeachers(schoolA)).total).toBe(3);
  });
});
