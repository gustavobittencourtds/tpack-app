import { z } from "zod";
import { emailSchema, newPasswordFields, passwordsMatch } from "@/modules/auth/schemas";

// Nomes entram no assunto dos e-mails, então não podem ter quebra de linha.
const singleLineName = (label: string) => {
  const subject = label.charAt(0).toUpperCase() + label.slice(1);
  return z
    .string()
    .trim()
    .min(1, `Informe ${label}.`)
    .min(3, `${subject} precisa ter pelo menos 3 letras.`)
    .max(120, `${subject} pode ter até 120 caracteres.`)
    .regex(/^[^\r\n]+$/, `${subject} precisa caber em uma só linha.`);
};

export const registerSchoolSchema = z
  .object({
    schoolName: singleLineName("o nome da escola"),
    name: singleLineName("o seu nome"),
    email: emailSchema,
    ...newPasswordFields,
  })
  .refine(...passwordsMatch);

export type RegisterSchoolInput = z.infer<typeof registerSchoolSchema>;

export const schoolNameSchema = singleLineName("o nome da escola");
export const personNameSchema = singleLineName("o seu nome");

export const schoolIdSchema = z.string().min(1).max(64);
