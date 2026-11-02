import { execSync } from "node:child_process";

export function applyMigrations(databaseUrl: string) {
  const options = {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: databaseUrl },
  } as const;

  execSync("npx prisma migrate deploy", options);
  execSync("npx prisma db seed", options);
}
