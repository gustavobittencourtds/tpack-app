import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const USER = "postgres";
const PASSWORD = "postgres";

interface StartOptions {
  port: number;
  databaseName: string;
  dataDirectory: string;
  /** Mantém os dados entre execuções. Usado pelo banco de desenvolvimento. */
  persistent?: boolean;
}

export async function startEmbeddedDatabase({
  port,
  databaseName,
  dataDirectory,
  persistent = false,
}: StartOptions) {
  const databaseDir = path.resolve(dataDirectory);
  if (!persistent) rmSync(databaseDir, { recursive: true, force: true });

  const postgres = new EmbeddedPostgres({
    databaseDir,
    user: USER,
    password: PASSWORD,
    port,
    persistent,
    onLog: () => {},
  });

  const alreadyInitialized = persistent && existsSync(path.join(databaseDir, "PG_VERSION"));
  if (!alreadyInitialized) await postgres.initialise();
  await postgres.start();
  if (!alreadyInitialized) await postgres.createDatabase(databaseName);

  return {
    url: `postgresql://${USER}:${PASSWORD}@127.0.0.1:${port}/${databaseName}`,
    stop: () => postgres.stop(),
  };
}
