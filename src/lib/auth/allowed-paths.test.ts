import { describe, expect, it } from "vitest";
import { isAllowedAuthPath } from "./allowed-paths";

describe("endpoints liberados do Better Auth", () => {
  it.each([
    "/api/auth/sign-in/email",
    "/api/auth/sign-out",
    "/api/auth/get-session",
    "/api/auth/change-password",
    "/api/auth/request-password-reset",
    "/api/auth/reset-password",
    "/api/auth/reset-password/um-token-qualquer",
  ])("libera %s, que as telas usam", (path) => {
    expect(isAllowedAuthPath(path)).toBe(true);
  });

  it.each([
    "/api/auth/update-user",
    "/api/auth/change-email",
    "/api/auth/delete-user",
    "/api/auth/sign-up/email",
    "/api/auth/sign-in/social",
    "/api/auth/list-sessions",
    // A confirmação passa pela tela do sistema, que exige um clique.
    "/api/auth/verify-email",
    "/api/auth/send-verification-email",
    "/api/auth/callback/google",
    "/api/auth/reset-password/token/extra",
    "/api/auth//update-user",
    "/api/auth/update%2Duser",
    "/api/authsign-in/email",
  ])("fecha %s", (path) => {
    expect(isAllowedAuthPath(path)).toBe(false);
  });
});
