import { expect, test } from "@playwright/test";
import { createManager, createPlatformAdmin, testDb } from "../support/factories";
import { expectNoAccessibilityViolations, signIn } from "./helpers";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

function uniqueEmail(prefix: string, projectName: string) {
  return `${prefix}-${projectName}-${Date.now()}@example.com`;
}

test("o administrador cria a própria escola e alterna entre as áreas", async ({ page }, info) => {
  const { user } = await createPlatformAdmin({ email: uniqueEmail("admin", info.project.name) });
  const schoolName = `Escola do Admin ${info.project.name} ${Date.now()}`;

  await signIn(page, user.email);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Aplicar o questionário" })).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Nome da escola").fill(schoolName);
  await page.getByRole("button", { name: "Criar minha escola" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByText(schoolName)).toBeVisible();

  await page.getByRole("link", { name: "Administração" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Aplicar o questionário" })).toHaveCount(0);
  await page.getByRole("link", { name: "Minha escola" }).click();
  await expect(page).toHaveURL(/\/painel$/);

  // Com escola, a primeira tela passa a ser a da escola.
  await page.goto("/entrar");
  await expect(page).toHaveURL(/\/painel$/);
});

test("as páginas públicas reconhecem quem já entrou", async ({ page }, info) => {
  const email = uniqueEmail("publico", info.project.name);
  await createManager({ email });
  await signIn(page, email);
  await expect(page).toHaveURL(/\/painel$/);

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Solicitar acesso" })).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: "Ir para a minha área" }).click();
  await expect(page).toHaveURL(/\/painel$/);

  await page.getByRole("link", { name: "Guia", exact: true }).click();
  await expect(page).toHaveURL(/\/guia$/);
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Minha área" }),
  ).toBeVisible();
});

test("o menu do celular leva às seções e fecha sozinho", async ({ page }) => {
  test.skip(Number(page.viewportSize()?.width) >= 768, "O menu só existe em telas pequenas.");
  await page.goto("/guia");

  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.locator("#menu-publico").getByRole("link", { name: "Como funciona" }).click();

  await expect(page).toHaveURL(/\/#como-funciona$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Como funciona" })).toBeInViewport();
});

test("o guia leva a cada seção pelos atalhos e mostra o exemplo", async ({ page }) => {
  await page.goto("/guia");

  await page.getByRole("navigation", { name: "Nesta página" }).getByText("As métricas").click();
  await expect(page).toHaveURL(/#metricas$/);
  await expect(page.getByRole("heading", { name: "As métricas de cada questão" })).toBeInViewport();
  // O exemplo do trabalho de conclusão de curso, com respostas 3,0 e 3,2.
  await expect(page.locator("#metricas").getByText("3,10", { exact: true }).first()).toBeVisible();
  await expect(page.locator("#metricas").getByText("3,23%")).toBeVisible();
  await expect(page.locator("#alertas").getByText("Abaixo de 3,5")).toBeVisible();
  await expect(page.getByText("© 2012 by", { exact: false }).first()).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test("o gestor vê e altera os próprios dados", async ({ page }, info) => {
  const email = uniqueEmail("dados", info.project.name);
  const newSchoolName = `Escola Renomeada ${info.project.name} ${Date.now()}`;
  await createManager({ email });
  await signIn(page, email);
  await expect(page).toHaveURL(/\/painel$/);

  await page.goto("/conta");
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue(email);
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByText("Gestor da escola", { exact: false })).toBeVisible();

  await page.getByLabel("Seu nome").fill("Nome Atualizado");
  await page.getByLabel("Nome da escola").fill(newSchoolName);
  await page.getByRole("button", { name: "Salvar dados" }).click();
  await expect(page.getByText("Dados salvos.")).toBeVisible();
  await expect(page.getByText(newSchoolName, { exact: true })).toBeVisible();

  await page.getByLabel("Nome da escola").fill("x");
  await page.getByRole("button", { name: "Salvar dados" }).click();
  await expect(page.getByText("O nome da escola precisa ter pelo menos 3 letras.")).toBeVisible();
  await expectNoAccessibilityViolations(page);
});
