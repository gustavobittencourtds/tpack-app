import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
vi.stubEnv("APP_URL", "https://tpack.example.com");
vi.stubEnv("EMAIL_TRANSPORT", "console");
vi.stubEnv("INVITATION_LINK_SECRET", "b".repeat(32));

const { createInvitationToken, invitationLink, parseInvitationToken, signatureMatches } =
  await import("./token");

describe("link do convite", () => {
  it("aceita a assinatura da mesma versão", () => {
    const parsed = parseInvitationToken(createInvitationToken("convite1", 1));

    expect(parsed?.invitationId).toBe("convite1");
    expect(signatureMatches("convite1", 1, String(parsed?.signature))).toBe(true);
  });

  it("recusa a assinatura de outra versão, usada depois de um reenvio", () => {
    const parsed = parseInvitationToken(createInvitationToken("convite1", 1));

    expect(signatureMatches("convite1", 2, String(parsed?.signature))).toBe(false);
  });

  it("não deixa aproveitar a assinatura em outro convite", () => {
    const parsed = parseInvitationToken(createInvitationToken("convite1", 1));

    expect(signatureMatches("convite2", 1, String(parsed?.signature))).toBe(false);
  });

  it("recusa assinatura adulterada ou de outro tamanho", () => {
    expect(signatureMatches("convite1", 1, "abc")).toBe(false);
  });

  it("gera o endereço a partir do APP_URL", () => {
    expect(invitationLink("convite1", 1)).toMatch(/^https:\/\/tpack\.example\.com\/q\/convite1\./);
  });

  it.each(["", "semponto", "a.b.c", "../../etc.abc", "id.com espaço", `${"a".repeat(65)}.abc`])(
    "recusa o formato inválido %j",
    (token) => {
      expect(parseInvitationToken(token)).toBeNull();
    },
  );
});
