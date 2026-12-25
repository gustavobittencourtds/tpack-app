import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { extractLink, readEmails } from "../support/emails";
import { TEST_PASSWORD } from "./accounts";

export async function signIn(page: Page, email: string, password = TEST_PASSWORD) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sair" }).locator("visible=true").click();
  await expect(page).toHaveURL(/\/entrar$/);
}

/** Abre o link de confirmação mais recente e aperta o botão, como o gestor faz. */
export async function confirmEmail(page: Page, email: string) {
  const messages = () =>
    readEmails().filter((item) => item.to === email && item.subject.startsWith("Confirme"));
  await expect.poll(() => messages().length).toBeGreaterThan(0);

  await page.goto(extractLink(String(messages().at(-1)?.text), /http\S+confirmar-email\S+/));
  await page.getByRole("button", { name: "Confirmar e-mail" }).click();
  await expect(page.getByText("E-mail confirmado.")).toBeVisible();
}

export async function expectNoAccessibilityViolations(page: Page) {
  // O Next.js envia o título logo depois do conteúdo. A checagem precisa da página completa.
  await expect(page).toHaveTitle(/TPACK/);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}
