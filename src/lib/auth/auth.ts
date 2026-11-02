import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

export const auth = betterAuth({
  appName: "TPACK",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // O cadastro com aprovação manual entra na fase 2. Até lá, a rota pública fica fechada.
    disableSignUp: true,
    minPasswordLength: 10,
  },
  session: {
    expiresIn: SESSION_DURATION_SECONDS,
    // Prazo fixo: depois de 7 dias o gestor entra de novo, mesmo em uso contínuo.
    disableSessionRefresh: true,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  plugins: [nextCookies()],
});
