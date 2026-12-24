import { jsPDF } from "jspdf";
import { describe, expect, it } from "vitest";
import { pdfText } from "./pdf-text";

describe("texto do PDF", () => {
  it("mantém o português e a pontuação que a fonte padrão tem", () => {
    const text = "Ação, avô, à noite: “formação” – 50% — R$ 10… nº 1 ª º © ™ €\nOutra linha";

    expect(pdfText(text)).toBe(text);
  });

  it("marca o emoji, sem perder o resto da linha", () => {
    expect(pdfText("Gostei 👏 muito")).toBe("Gostei [emoji] muito");
  });

  it.each(["👩🏽‍🏫", "❤️", "🇧🇷", "👍🏿", "👨‍👩‍👧‍👦", "👏👏👏", "1️⃣"])("conta %s como uma só marca", (emoji) => {
    expect(pdfText(`Bom ${emoji}!`)).toBe("Bom [emoji]!");
  });

  it("troca setas e sinais por equivalentes", () => {
    expect(pdfText("internet → urgente, nota ≥ 3")).toBe("internet -> urgente, nota >= 3");
    expect(pdfText("ida ↔ volta")).toBe("ida <-> volta");
  });

  it("junta letra e acento enviados separados", () => {
    expect(pdfText("formac\u0327a\u0303o")).toBe("formação");
  });

  it("tira só o acento que a fonte não tem e remove marcas invisíveis", () => {
    expect(pdfText("Ionuț")).toBe("Ionut");
    expect(pdfText("a\u200bb\u202fc\td")).toBe("ab c d");
    expect(pdfText("linha 1\r\nlinha 2")).toBe("linha 1\nlinha 2");
  });

  it("usa ? quando não há equivalente", () => {
    expect(pdfText("日本")).toBe("??");
  });

  it("o resultado sempre cabe na fonte padrão do jsPDF", () => {
    const doc = new jsPDF();
    doc.text(pdfText("Precisamos de internet → urgente 👏"), 10, 10);

    expect(Buffer.from(doc.output("arraybuffer")).toString("latin1")).toContain(
      "(Precisamos de internet -> urgente [emoji]) Tj",
    );
  });
});
