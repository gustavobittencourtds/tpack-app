export const AUTH_BASE_PATH = "/api/auth";

/**
 * Os únicos endpoints do Better Auth que as telas usam. O resto (troca de e-mail, edição do
 * usuário, exclusão de conta, login social, sessões) fica fechado, porque pularia as regras do
 * sistema, como a validação do nome em "Minha conta".
 */
const ALLOWED_PATHS = new Set([
  "/sign-in/email",
  "/sign-out",
  "/get-session",
  "/change-password",
  "/request-password-reset",
  "/reset-password",
  "/ok",
  "/error",
]);

// O link do e-mail de redefinição passa por /reset-password/<token> antes de abrir a tela.
const RESET_LINK = /^\/reset-password\/[^/]+$/;

export function isAllowedAuthPath(pathname: string) {
  if (!pathname.startsWith(`${AUTH_BASE_PATH}/`)) return false;
  const path = pathname.slice(AUTH_BASE_PATH.length);
  return ALLOWED_PATHS.has(path) || RESET_LINK.test(path);
}
