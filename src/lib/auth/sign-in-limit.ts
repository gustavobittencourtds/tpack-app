import { APIError, createAuthMiddleware } from "better-auth/api";
import { clearRateLimit, consumeRateLimit } from "@/lib/rate-limit";

const SIGN_IN_PATH = "/sign-in/email";
const MAX_EMAIL_LENGTH = 254;
const RULE = { max: 10, windowSeconds: 15 * 60 };

function limitKey(email: string) {
  return `sign-in:${email.toLowerCase()}`;
}

function submittedEmail(body: unknown) {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" && email.length <= MAX_EMAIL_LENGTH ? email : null;
}

export async function clearSignInAttempts(email: string) {
  await clearRateLimit(limitKey(email));
}

/**
 * O limite do Better Auth é por endereço IP, e não impede tentar a senha de uma conta a partir de
 * vários. Este conta por e-mail, exista ele ou não, para o bloqueio não revelar quem tem conta.
 */
export const signInLimit = {
  before: createAuthMiddleware(async (ctx) => {
    if (ctx.path !== SIGN_IN_PATH) return;
    const email = submittedEmail(ctx.body);
    if (email && !(await consumeRateLimit(limitKey(email), RULE))) {
      throw new APIError("TOO_MANY_REQUESTS", { message: "Muitas tentativas." });
    }
  }),
  after: createAuthMiddleware(async (ctx) => {
    if (ctx.path !== SIGN_IN_PATH || !ctx.context.newSession) return;
    const email = submittedEmail(ctx.body);
    if (email) await clearSignInAttempts(email);
  }),
};
