import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type SchoolStatus } from "@/generated/prisma/client";

export const DEFAULT_TEST_PASSWORD = "senha-de-teste-123";

export const testDb = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

export async function resetDatabase() {
  await testDb.$executeRaw`TRUNCATE "School", "User", "Verification", "RateLimit" CASCADE`;
}

async function createUser(overrides: { email?: string; isPlatformAdmin?: boolean } = {}) {
  const id = randomUUID();
  const user = await testDb.user.create({
    data: {
      id,
      name: "Pessoa de Teste",
      email: overrides.email ?? `${id}@example.com`,
      isPlatformAdmin: overrides.isPlatformAdmin ?? false,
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
  overrides: { email?: string; schoolStatus?: SchoolStatus; schoolName?: string } = {},
) {
  const user = await createUser({ email: overrides.email });
  const school = await testDb.school.create({
    data: {
      name: overrides.schoolName ?? "Escola de Teste",
      status: overrides.schoolStatus ?? "APPROVED",
      members: { create: { userId: user.id } },
    },
  });
  return { user, school, password: DEFAULT_TEST_PASSWORD };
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

export async function createPlatformAdmin(overrides: { email?: string } = {}) {
  const user = await createUser({ ...overrides, isPlatformAdmin: true });
  return { user, password: DEFAULT_TEST_PASSWORD };
}
