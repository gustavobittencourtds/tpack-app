import { describe, expect, it } from "vitest";
import instrument from "../../../prisma/data/tpack-xs-v1.json";
import { CONSTRUCT_SUGGESTIONS, constructSuggestion } from "./construct-suggestions";
import type { SectionResult } from "./service";
import { summarize } from "./statistics";

const suggestionFor = (key: string, scores: number[], kind: SectionResult["kind"] = "CONSTRUCT") =>
  constructSuggestion({ key, kind, construct: summarize(scores) });

describe("sugestões por construto", () => {
  it("existe uma para cada construto do questionário, e só para eles", () => {
    const constructs = instrument.sections.filter(({ kind }) => kind === "CONSTRUCT");

    expect(Object.keys(CONSTRUCT_SUGGESTIONS).sort()).toEqual(
      constructs.map(({ key }) => key).sort(),
    );
  });

  it("aparece quando a nota do construto fica abaixo de 3,5", () => {
    expect(suggestionFor("PK", [3.4, 3.5])).toBe(CONSTRUCT_SUGGESTIONS.PK);
    // 3,475 aparece como 3,48, mas o limite usa a nota sem arredondar.
    expect(suggestionFor("TK", [3.475])).toBe(CONSTRUCT_SUGGESTIONS.TK);
  });

  it("não aparece a partir de 3,5, sem respostas ou fora dos construtos", () => {
    expect(suggestionFor("PK", [3.5, 3.5])).toBeNull();
    expect(suggestionFor("PK", [])).toBeNull();
    expect(suggestionFor("TDIC", [1, 1], "COMPLEMENTARY")).toBeNull();
  });
});
