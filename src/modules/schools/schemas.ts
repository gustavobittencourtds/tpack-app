import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/modules/auth/password-policy";

// Nomes entram no assunto dos e-mails, então não podem ter quebra de linha.
const singleLineName = (label: string) =>
  z
    .string()
    .trim()
    .min(3, `Informe ${label}.`)
    .max(120, `Use até 120 caracteres em ${label}.`)
    .regex(/^[^\r\n]+$/, `Use uma só linha em ${label}.`);

export const registerSchoolSchema = z
  .object({
    schoolName: singleLineName("o nome da escola"),
    name: singleLineName("o seu nome"),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email("Informe um e-mail válido.").max(254, "Informe um e-mail válido.")),
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      .max(MAX_PASSWORD_LENGTH, `Use até ${MAX_PASSWORD_LENGTH} caracteres.`),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "As senhas não são iguais.",
  });

export type RegisterSchoolInput = z.infer<typeof registerSchoolSchema>;

export const schoolNameSchema = singleLineName("o nome da escola");
export const personNameSchema = singleLineName("o seu nome");

export const schoolIdSchema = z.string().min(1).max(64);
