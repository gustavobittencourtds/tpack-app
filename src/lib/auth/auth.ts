import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { runInBackground } from "@/lib/background";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/modules/auth/password-policy";
import { sendPasswordResetEmail } from "@/modules/email/service";

export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;
const FIFTEEN_MINUTES = 60 * 15;

export const auth = betterAuth({
  appName: "TPACK",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // O cadastro cria escola e gestor juntos, em registerSchool. A rota pública fica fechada.
    disableSignUp: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) => sendPasswordResetEmail(user.email, url),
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
      "/request-password-reset": { window: FIFTEEN_MINUTES, max: 3 },
      "/reset-password": { window: FIFTEEN_MINUTES, max: 10 },
      "/change-password": { window: 60, max: 5 },
    },
  },
  advanced: {
    backgroundTasks: { handler: runInBackground },
  },
  plugins: [nextCookies()],
});
