import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
vi.stubEnv("APP_URL", "https://tpack.example.com");
vi.stubEnv("EMAIL_TRANSPORT", "console");
vi.stubEnv("INVITATION_LINK_SECRET", "b".repeat(32));

const { managerInviteLink, managerInviteMatches, parseManagerInviteToken } =
  await import("./token");
const { createInvitationToken, signatureMatches } = await import("@/modules/invitations/token");

const EXPIRES = new Date("2027-01-10T12:00:00Z");

function signatureOf(link: string) {
  return String(parseManagerInviteToken(String(link.split("token=")[1]))?.signature);
}

describe("link do convite para a gestão", () => {
  const link = managerInviteLink("convite1", EXPIRES);

  it("vale para o próprio convite e a própria validade", () => {
    expect(link).toMatch(/^https:\/\/tpack\.example\.com\/convite\?token=convite1\./);
    expect(managerInviteMatches("convite1", EXPIRES, signatureOf(link))).toBe(true);
  });

  it("deixa de valer para outro convite ou depois de um reenvio, que muda a validade", () => {
    const later = new Date(EXPIRES.getTime() + 1);
    expect(managerInviteMatches("convite2", EXPIRES, signatureOf(link))).toBe(false);
    expect(managerInviteMatches("convite1", later, signatureOf(link))).toBe(false);
  });

  it("não se confunde com o link do questionário, mesmo com o mesmo id", () => {
    const survey = String(createInvitationToken("convite1", EXPIRES.getTime()).split(".")[1]);
    expect(managerInviteMatches("convite1", EXPIRES, survey)).toBe(false);
    expect(signatureMatches("convite1", EXPIRES.getTime(), signatureOf(link))).toBe(false);
  });
});
