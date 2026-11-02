import { expect, test, type Page } from "@playwright/test";
import { createManager, testDb } from "../support/factories";
import { expectNoAccessibilityViolations, signIn } from "./helpers";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

async function signInAsNewManager(page: Page) {
  const manager = await createManager({ schoolName: "Escola dos Professores" });
  await signIn(page, manager.user.email, manager.password);
  await expect(page).toHaveURL(/\/painel$/);
  await page.getByRole("link", { name: "Professores" }).click();
  await expect(page).toHaveURL(/\/professores$/);
  return manager;
}

async function addTeacher(page: Page, name: string, email: string) {
  await page.getByRole("link", { name: "Adicionar professor" }).click();
  await expect(page).toHaveURL(/\/professores\/novo$/);
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("E-mail", { exact: true }).fill(email);
}

test("adiciona, edita e valida um professor", async ({ page }) => {
  await signInAsNewManager(page);
  await expect(page.getByText("Nenhum professor cadastrado ainda.")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await addTeacher(page, "Ana Lima", "invalido");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveValue("Ana Lima");
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("E-mail", { exact: true }).fill("ANA@example.com");
  await page.getByLabel(/Área do conhecimento/).selectOption({ label: "Matemática" });
  await page.getByLabel(/Etapa de ensino/).selectOption({ label: "Ensino Médio" });
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page).toHaveURL(/aviso=criado/);
  await expect(page.getByText("Professor adicionado.")).toBeVisible();
  await expect(page.getByText("ana@example.com")).toBeVisible();
  await expect(page.getByText("Matemática · Ensino Médio")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("link", { name: "Editar Ana Lima" }).click();
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue("ana@example.com");
  await page.getByLabel("Nome", { exact: true }).fill("Ana Lima Souza");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Alterações salvas.")).toBeVisible();
  await expect(page.getByText("Ana Lima Souza")).toBeVisible();
});

test("não aceita e-mail repetido na escola", async ({ page }) => {
  await signInAsNewManager(page);

  await addTeacher(page, "Ana Lima", "ana@example.com");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Professor adicionado.")).toBeVisible();

  await addTeacher(page, "Outra Ana", "ana@example.com");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Já existe um professor com este e-mail").first()).toBeVisible();
});

test("arquiva, restaura e exclui com confirmação", async ({ page }) => {
  await signInAsNewManager(page);
  await addTeacher(page, "Ana Lima", "ana@example.com");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Professor adicionado.")).toBeVisible();

  await page.getByRole("button", { name: "Arquivar Ana Lima" }).click();
  await expect(page.getByText("Nenhum professor cadastrado ainda.")).toBeVisible();

  await page.getByRole("link", { name: "Arquivados" }).click();
  await expect(page.getByText("ana@example.com")).toBeVisible();
  await page.getByRole("button", { name: "Restaurar Ana Lima" }).click();
  await expect(page.getByText("Nenhum professor arquivado.")).toBeVisible();

  await page.getByRole("link", { name: "Ativos" }).click();
  await page.getByRole("button", { name: "Arquivar Ana Lima" }).click();
  await expect(page.getByText("Nenhum professor cadastrado ainda.")).toBeVisible();
  await page.getByRole("link", { name: "Arquivados" }).click();

  await page.getByRole("button", { name: "Excluir definitivamente Ana Lima" }).click();
  await expect(page.getByText("não pode ser desfeito")).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByText("ana@example.com")).toBeVisible();

  await page.getByRole("button", { name: "Excluir definitivamente Ana Lima" }).click();
  await page.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByText("Nenhum professor arquivado.")).toBeVisible();
});

test("busca por nome e e-mail", async ({ page }) => {
  const { school } = await signInAsNewManager(page);
  await testDb.teacher.createMany({
    data: [
      { schoolId: school.id, name: "Ana Lima", email: "ana@example.com" },
      { schoolId: school.id, name: "Bia Souza", email: "bia@escola.org" },
    ],
  });
  await page.reload();

  await page.getByRole("searchbox").fill("escola.org");
  await page.getByRole("button", { name: "Buscar" }).click();

  await expect(page.getByText("Bia Souza")).toBeVisible();
  await expect(page.getByText("Ana Lima")).toHaveCount(0);
});

test("importa por CSV depois de conferir a prévia", async ({ page }) => {
  const { school } = await signInAsNewManager(page);
  await testDb.teacher.create({
    data: { schoolId: school.id, name: "Carla Antiga", email: "carla@example.com" },
  });

  await page.getByRole("link", { name: "Importar CSV" }).click();
  await expect(page).toHaveURL(/\/professores\/importar$/);
  await expectNoAccessibilityViolations(page);

  const csv = [
    "nome;email;area;etapa",
    "Ana Lima;ana@example.com;Matemática;Ensino Médio",
    "Bia Souza;bia@example.com;;",
    "X;invalido;;",
    "Carla Nova;carla@example.com;;",
  ].join("\n");
  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "professores.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Ver prévia" }).click();

  await expect(page.getByText("Nada foi gravado ainda.")).toBeVisible();
  await expect(page.getByText("Linha 4")).toBeVisible();
  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await expect(page.getByText("Já cadastrado nesta escola.")).toBeVisible();
  await expectNoAccessibilityViolations(page);
  expect(await testDb.teacher.count({ where: { schoolId: school.id } })).toBe(1);

  await page.getByRole("button", { name: "Importar 2 professores" }).click();
  await expect(page.getByText("2 professores importados.")).toBeVisible();
  await expect(page.getByText("2 linhas ignoradas.")).toBeVisible();

  await page.getByRole("link", { name: "Ver professores" }).click();
  await expect(page.getByText("Ana Lima")).toBeVisible();
  await expect(page.getByText("Carla Antiga")).toBeVisible();
  await expect(page.getByText("Carla Nova")).toHaveCount(0);
});

test("mostra o erro de um arquivo sem as colunas", async ({ page }) => {
  await signInAsNewManager(page);
  await page.goto("/professores/importar");

  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "errado.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b\n1,2"),
  });
  await page.getByRole("button", { name: "Ver prévia" }).click();

  await expect(page.getByText('precisa ter as colunas "nome" e "email"')).toBeVisible();
});

test("o modelo de CSV pode ser baixado", async ({ page }) => {
  await signInAsNewManager(page);
  await page.goto("/professores/importar");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Baixar modelo em CSV" }).click();

  expect((await download).suggestedFilename()).toBe("modelo-professores.csv");
});

test("um gestor não vê nem edita professor de outra escola", async ({ page }) => {
  const other = await createManager({ schoolName: "Outra Escola" });
  const teacher = await testDb.teacher.create({
    data: { schoolId: other.school.id, name: "Pessoa Secreta", email: "secreta@example.com" },
  });
  await signInAsNewManager(page);

  await expect(page.getByText("Pessoa Secreta")).toHaveCount(0);

  const response = await page.goto(`/professores/${teacher.id}/editar`);
  expect(response?.status()).toBe(404);
  await expect(page.getByText("secreta@example.com")).toHaveCount(0);
});
