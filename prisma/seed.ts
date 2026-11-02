import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

interface InstrumentFile {
  key: string;
  name: string;
  intro: string[];
  sections: {
    key: string;
    title: string;
    kind: "CONSTRUCT" | "COMPLEMENTARY" | "CLOSING";
    questions: { type: "SCALE" | "TEXT"; text: string; note?: string }[];
  }[];
}

const instrument = JSON.parse(
  readFileSync(new URL("./data/tpack-xs-v1.json", import.meta.url), "utf8"),
) as InstrumentFile;

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

// Uma versão já criada nunca é alterada, porque há respostas ligadas às questões dela.
const existing = await db.instrument.findUnique({ where: { key: instrument.key } });

if (!existing) {
  await db.instrument.create({
    data: {
      key: instrument.key,
      name: instrument.name,
      intro: instrument.intro,
      sections: {
        create: instrument.sections.map((section, sectionIndex) => ({
          key: section.key,
          title: section.title,
          kind: section.kind,
          position: sectionIndex + 1,
          questions: {
            create: section.questions.map((question, questionIndex) => ({
              ...question,
              position: questionIndex + 1,
            })),
          },
        })),
      },
    },
  });
}

await db.$disconnect();
