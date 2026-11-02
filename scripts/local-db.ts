import { startEmbeddedDatabase } from "../tests/support/embedded-database";

// Banco para desenvolvimento local, sem precisar de Docker. Os dados ficam em .local/postgres.
const database = await startEmbeddedDatabase({
  port: 54329,
  databaseName: "tpack",
  dataDirectory: ".local/postgres",
  persistent: true,
});

console.log(`Postgres local em ${database.url}. Pressione Ctrl+C para encerrar.`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void database.stop().then(() => process.exit(0));
  });
}
