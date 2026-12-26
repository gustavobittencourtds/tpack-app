import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
vi.stubEnv("APP_URL", "http://localhost:3000");
vi.stubEnv("INVITATION_LINK_SECRET", "b".repeat(32));
vi.stubEnv("EMAIL_TRANSPORT", "console");
vi.stubEnv("CRON_SECRET", undefined);

const { isCronRequest } = await import("./cron");

describe("tarefas agendadas", () => {
  it("sem segredo configurado, recusa todo mundo", () => {
    for (const value of ["Bearer undefined", "Bearer ", "Bearer"]) {
      expect(isCronRequest(new Headers({ authorization: value }))).toBe(false);
    }
    expect(isCronRequest(new Headers())).toBe(false);
  });
});
