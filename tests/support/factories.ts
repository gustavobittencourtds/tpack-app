import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type SchoolStatus } from "@/generated/prisma/client";

export const DEFAULT_TEST_PASSWORD = "senha-de-teste-123";

// Os testes apagam todas as tabelas. Nunca podem rodar contra um banco remoto, como o do Neon.
const testDatabaseHost = new URL(String(process.env.DATABASE_URL)).hostname;
if (!["127.0.0.1", "localhost"].includes(testDatabaseHost)) {
  throw new Error(`Testes recusados: o banco ${testDatabaseHost} não é local.`);
}

export const testDb = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

export async function resetDatabase() {
  await testDb.$executeRaw`TRUNCATE "School", "User", "Verification", "RateLimit" CASCADE`;
}

async function createUser(
  overrides: { email?: string; isPlatformAdmin?: boolean; emailVerified?: boolean } = {},
) {
  const id = randomUUID();
  const user = await testDb.user.create({
    data: {
      id,
      name: "Pessoa de Teste",
      email: overrides.email ?? `${id}@example.com`,
      isPlatformAdmin: overrides.isPlatformAdmin ?? false,
      emailVerified: overrides.emailVerified ?? true,
    },
  });
  await testDb.account.create({
    data: {
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(DEFAULT_TEST_PASSWORD),
    },
  });
  return user;
}

export async function createManager(
  overrides: {
    email?: string;
    schoolStatus?: SchoolStatus;
    schoolName?: string;
    emailVerified?: boolean;
  } = {},
) {
  const user = await createUser({
    email: overrides.email,
    emailVerified: overrides.emailVerified,
  });
  const school = await testDb.school.create({
    data: {
      name: overrides.schoolName ?? "Escola de Teste",
      status: overrides.schoolStatus ?? "APPROVED",
      members: { create: { userId: user.id } },
    },
  });
  return { user, school, password: DEFAULT_TEST_PASSWORD };
}

/** Outra pessoa na gestão de uma escola que já existe. */
export async function addManager(schoolId: string, overrides: { email?: string } = {}) {
  const user = await createUser(overrides);
  await testDb.schoolMember.create({ data: { schoolId, userId: user.id } });
  return { user, password: DEFAULT_TEST_PASSWORD };
}

export async function createTeachers(schoolId: string, count: number) {
  const ids = Array.from({ length: count }, () => randomUUID());
  await testDb.teacher.createMany({
    data: ids.map((id, index) => ({
      id,
      schoolId,
      name: `Professor ${index + 1}`,
      email: `${id}@example.com`,
    })),
  });
  return testDb.teacher.findMany({ where: { id: { in: ids } }, orderBy: { name: "asc" } });
}

/** Rodada aberta com um professor convidado, sem passar pelo envio de e-mails. */
export async function createOpenInvitation(
  overrides: { schoolName?: string; teacherArea?: "MATHEMATICS" } = {},
) {
  const { user, school, password } = await createManager({ schoolName: overrides.schoolName });
  const [teacher] = await createTeachers(school.id, 1);
  const instrument = await testDb.instrument.findUniqueOrThrow({
    where: { key: "tpack-xs-v1" },
    include: {
      sections: {
        orderBy: { position: "asc" },
        include: { questions: { orderBy: { position: "asc" } } },
      },
    },
  });
  const round = await testDb.round.create({
    data: {
      schoolId: school.id,
      instrumentId: instrument.id,
      createdById: user.id,
      number: 1,
      status: "OPEN",
      openedAt: new Date(),
      closesAt: new Date(Date.now() + 7 * 86_400_000),
    },
  });
  const invitation = await testDb.invitation.create({
    data: {
      roundId: round.id,
      schoolId: school.id,
      teacherId: String(teacher?.id),
      deliveryStatus: "SENT",
    },
  });
  const questions = instrument.sections.flatMap((section) => section.questions);
  return {
    user,
    password,
    school,
    round,
    invitation,
    teacher: teacher as NonNullable<typeof teacher>,
    sections: instrument.sections,
    scaleQuestions: questions.filter((question) => question.type === "SCALE"),
    commentQuestion: questions.find(
      (question) => question.type === "TEXT",
    ) as (typeof questions)[0],
  };
}

export async function createPlatformAdmin(overrides: { email?: string } = {}) {
  const user = await createUser({ ...overrides, isPlatformAdmin: true });
  return { user, password: DEFAULT_TEST_PASSWORD };
}
