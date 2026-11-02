import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54331/tpack_e2e";

const serverEnv = {
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: "segredo-usado-somente-nos-testes-de-navegador",
  APP_URL: baseURL,
  INVITATION_LINK_SECRET: "segredo-dos-links-usado-somente-em-testes",
  // Nunca envia e-mails de verdade, mesmo com credenciais no .env local.
  EMAIL_TRANSPORT: "file",
  EMAIL_OUTPUT_FILE: ".local/emails-e2e.jsonl",
};

// Os testes também precisam: abrem o banco, leem os e-mails e geram links de convite.
Object.assign(process.env, serverEnv);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // O artigo registrou instabilidade no Safari, então o WebKit é obrigatório.
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
    // No iPhone, o toque na barra do slider tem comportamento próprio. Vale só para o questionário.
    { name: "iphone", testMatch: /survey\.spec\.ts/, use: { ...devices["iPhone 14"] } },
  ],
  webServer: [
    // Na CI, o banco já é um serviço. Localmente, sobe um banco embutido.
    ...(process.env.TEST_DATABASE_URL
      ? []
      : [
          {
            command: "npx tsx tests/e2e/start-database.ts",
            port: 54331,
            reuseExistingServer: false,
            timeout: 120_000,
          },
        ]),
    {
      command: `npm run build && npx next start -p ${PORT}`,
      url: baseURL,
      reuseExistingServer: false,
      timeout: 300_000,
      env: serverEnv,
    },
  ],
});
