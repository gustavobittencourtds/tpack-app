import { mkdirSync } from "node:fs";
import { startEmbeddedDatabase } from "./embedded-database";
import { applyMigrations } from "./migrate";

export default async function setup() {
  // Na CI, TEST_DATABASE_URL aponta para um serviço Postgres. Localmente, sobe um banco embutido.
  const external = process.env.TEST_DATABASE_URL;
  const database = external
    ? { url: external, stop: async () => {} }
    : await startEmbeddedDatabase({
        port: 54330,
        databaseName: "tpack_test",
        dataDirectory: ".local/postgres-test",
      });

  mkdirSync(".local", { recursive: true });
  applyMigrations(database.url);
  process.env.DATABASE_URL = database.url;
  process.env.BETTER_AUTH_SECRET = "segredo-usado-somente-nos-testes-de-integracao";
  process.env.APP_URL = "http://localhost:3000";
  process.env.INVITATION_LINK_SECRET = "segredo-dos-links-usado-somente-em-testes";
  process.env.CRON_SECRET = "segredo-das-tarefas-usado-somente-em-testes";
  process.env.EMAIL_TRANSPORT = "file";
  process.env.EMAIL_OUTPUT_FILE = ".local/emails-integration.jsonl";

  return () => database.stop();
}
