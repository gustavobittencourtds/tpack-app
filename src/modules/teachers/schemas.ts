import { z } from "zod";
import { TEACHER_AREA_KEYS, TEACHING_STAGE_KEYS } from "./options";

const emptyToNull = (value: unknown) => (value === "" || value === undefined ? null : value);

export const teacherSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Informe o nome.")
    .min(2, "O nome precisa ter pelo menos 2 letras.")
    .max(120, "Use até 120 caracteres no nome.")
    .regex(/^[^\r\n]+$/, "Use uma só linha no nome."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Informe um e-mail válido.").max(254, "Informe um e-mail válido.")),
  area: z.preprocess(
    emptyToNull,
    z.enum(TEACHER_AREA_KEYS, "Escolha uma área da lista.").nullable(),
  ),
  stage: z.preprocess(
    emptyToNull,
    z.enum(TEACHING_STAGE_KEYS, "Escolha uma etapa da lista.").nullable(),
  ),
});

export type TeacherInput = z.infer<typeof teacherSchema>;

export const teacherIdSchema = z.string().min(1).max(64);
