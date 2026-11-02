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

  applyMigrations(database.url);
  process.env.DATABASE_URL = database.url;
  process.env.BETTER_AUTH_SECRET = "segredo-usado-somente-nos-testes-de-integracao";
  process.env.APP_URL = "http://localhost:3000";

  return () => database.stop();
}
