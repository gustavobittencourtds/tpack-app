import { describe, expect, it } from "vitest";
import {
  formatScaleValue,
  renderOutboxEmail,
  renderPasswordResetEmail,
  renderSurveyConfirmationEmail,
} from "./templates";

describe("modelos de e-mail", () => {
  it("escapa dados do usuário no HTML e os mantém legíveis no texto", () => {
    const email = renderOutboxEmail({
      type: "NEW_SCHOOL_REQUEST",
      payload: {
        schoolName: "<script>alert(1)</script>",
        managerName: "Ana & Bia",
        managerEmail: "ana@example.com",
        reviewUrl: "https://example.com/admin",
      },
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("Ana &amp; Bia");
    expect(email.text).toContain("Ana & Bia");
    expect(email.text).toContain("https://example.com/admin");
  });

  it("inclui o link de redefinição de senha", () => {
    const url = "https://example.com/api/auth/reset-password/abc?callbackURL=%2Fredefinir-senha";
    const email = renderPasswordResetEmail(url);

    expect(email.text).toContain(url);
    expect(email.html).toContain("Redefinir senha");
  });

  it("inclui a cópia das respostas na confirmação, escapando o comentário", () => {
    const email = renderSurveyConfirmationEmail("Escola A", [
      {
        title: "Conhecimento pedagógico",
        answers: [{ question: "Posso adaptar", answer: formatScaleValue("3.7") }],
      },
      { title: "Encerramento", answers: [{ question: "Comentário", answer: "<b>Oi</b>" }] },
    ]);

    expect(email.text).toContain("• Posso adaptar: 3,7");
    expect(email.text).toContain("Conhecimento pedagógico");
    expect(email.html).toContain("&lt;b&gt;Oi&lt;/b&gt;");
    expect(email.html).not.toContain("<b>Oi</b>");
  });

  it("não informa o motivo nem dados de terceiros na recusa", () => {
    const email = renderOutboxEmail({
      type: "SCHOOL_REJECTED",
      payload: { schoolName: "Escola A" },
    });

    expect(email.text).toBe("A solicitação de acesso de Escola A não foi aprovada.");
  });
});
