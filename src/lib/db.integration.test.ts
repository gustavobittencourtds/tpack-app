import { execSync } from "node:child_process";
import { expect, it } from "vitest";

it("as migrations acompanham o schema do Prisma", () => {
  const databaseUrl = process.env.DATABASE_URL;

  // Com --exit-code, o comando falha se o banco migrado for diferente do schema.
  expect(() =>
    execSync(
      "npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code",
      { stdio: "pipe", env: { ...process.env, DIRECT_URL: databaseUrl } },
    ),
  ).not.toThrow();
});
