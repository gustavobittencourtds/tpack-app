import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./password-policy";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Informe um e-mail válido.").max(254, "Informe um e-mail válido."));

/** Para criar uma conta. Use junto com passwordsMatch. */
export const newPasswordFields = {
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
    .max(MAX_PASSWORD_LENGTH, `Use até ${MAX_PASSWORD_LENGTH} caracteres.`),
  confirmPassword: z.string(),
};

export const passwordsMatch: [
  (value: { password: string; confirmPassword: string }) => boolean,
  { path: string[]; message: string },
] = [
  (value) => value.password === value.confirmPassword,
  { path: ["confirmPassword"], message: "As senhas não são iguais." },
];
