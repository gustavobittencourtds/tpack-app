import { z } from "zod";

const envSchema = z
  .object({
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    APP_URL: z.url(),
    // Exclusivo dos links de convite, para trocá-lo sem derrubar as sessões, e vice-versa.
    INVITATION_LINK_SECRET: z.string().min(32),
    // Sem valor padrão, para um ambiente mal configurado falhar em vez de não enviar e-mails.
    EMAIL_TRANSPORT: z.enum(["smtp", "console", "file"]),
    EMAIL_USER: z.string().optional(),
    EMAIL_PASS: z.string().optional(),
    EMAIL_OUTPUT_FILE: z.string().optional(),
    // Protege as tarefas agendadas da Vercel, como os lembretes automáticos.
    CRON_SECRET: z.string().min(32).optional(),
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((value, context) => {
    const require = (field: "EMAIL_USER" | "EMAIL_PASS" | "EMAIL_OUTPUT_FILE") => {
      if (!value[field]) {
        context.addIssue({ code: "custom", path: [field], message: "Obrigatória" });
      }
    };

    if (value.EMAIL_TRANSPORT === "smtp") {
      require("EMAIL_USER");
      require("EMAIL_PASS");
    }
    if (value.EMAIL_TRANSPORT === "file") require("EMAIL_OUTPUT_FILE");
    // Os outros transportes gravam links de redefinição de senha em logs ou arquivos.
    if (value.VERCEL_ENV === "production" && value.EMAIL_TRANSPORT !== "smtp") {
      context.addIssue({ code: "custom", path: ["EMAIL_TRANSPORT"], message: "Use smtp" });
    }
    // Sem ela, os lembretes prometidos na tela nunca sairiam, e ninguém perceberia.
    if (value.VERCEL_ENV === "production" && !value.CRON_SECRET) {
      context.addIssue({ code: "custom", path: ["CRON_SECRET"], message: "Obrigatória" });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Lista só os nomes, para nunca escrever segredos em logs.
    const names = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${names}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
