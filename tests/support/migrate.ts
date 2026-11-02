import { execSync } from "node:child_process";

export function applyMigrations(databaseUrl: string) {
  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: databaseUrl },
  });
}
