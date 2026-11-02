import { startEmbeddedDatabase } from "../support/embedded-database";

const database = await startEmbeddedDatabase({
  port: 54331,
  databaseName: "tpack_e2e",
  dataDirectory: ".local/postgres-e2e",
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void database.stop().then(() => process.exit(0));
  });
}
