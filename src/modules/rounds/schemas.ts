import { z } from "zod";

const MAX_DEADLINE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

/** O prazo vale até o fim do dia escolhido, no horário de Brasília. */
export function parseDeadline(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  // Datas como 31/02 "viram" março no Date. A comparação recusa esses casos.
  if (calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) return null;

  return new Date(`${value}T23:59:59-03:00`);
}

const deadlineFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Formato aceito por campos de data: AAAA-MM-DD, no horário de Brasília. */
export function toDateInputValue(date: Date) {
  return deadlineFormatter.format(date);
}

export function defaultDeadlineValue(now = new Date()) {
  return toDateInputValue(new Date(now.getTime() + 14 * DAY_MS));
}

export const deadlineSchema = z
  .string()
  .transform((value, context) => {
    const deadline = parseDeadline(value);
    if (!deadline) {
      context.addIssue({ code: "custom", message: "Escolha a data de encerramento." });
      return z.NEVER;
    }
    return deadline;
  })
  .refine((deadline) => deadline > new Date(), "Escolha uma data de hoje em diante.")
  .refine(
    (deadline) => deadline.getTime() < Date.now() + MAX_DEADLINE_DAYS * DAY_MS,
    "Escolha uma data em até um ano.",
  );

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

export const roundSchema = z.object({
  title: optionalText(120, "Use até 120 caracteres no título.").refine(
    (value) => !value || !/[\r\n]/.test(value),
    "Use uma só linha no título.",
  ),
  closesAt: deadlineSchema,
  inviteMessage: optionalText(1000, "Use até 1.000 caracteres na mensagem."),
  teacherIds: z.array(z.string().min(1).max(64)).max(5000),
  autoReminders: z.boolean(),
});

export type RoundInput = z.infer<typeof roundSchema>;

export const idSchema = z.string().min(1).max(64);
export const idListSchema = z.array(idSchema).min(1, "Escolha pelo menos um professor.").max(5000);
