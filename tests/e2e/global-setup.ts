import { mkdirSync } from "node:fs";
import { clearEmails } from "../support/emails";
import { createManager, createPlatformAdmin, resetDatabase, testDb } from "../support/factories";
import { applyMigrations } from "../support/migrate";
import { ADMIN_EMAIL, MANAGER_EMAIL, PENDING_MANAGER_EMAIL, SCHOOL_NAME } from "./accounts";

export default async function globalSetup() {
  mkdirSync(".local", { recursive: true });
  clearEmails();
  applyMigrations(String(process.env.DATABASE_URL));

  await resetDatabase();
  await createManager({ email: MANAGER_EMAIL, schoolName: SCHOOL_NAME });
  await createManager({ email: PENDING_MANAGER_EMAIL, schoolStatus: "PENDING" });
  await createPlatformAdmin({ email: ADMIN_EMAIL });
  await testDb.$disconnect();
}
