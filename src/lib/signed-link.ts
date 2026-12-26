import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/** Assinatura dos links enviados por e-mail. O link nunca fica guardado no banco. */
export function signLink(payload: string) {
  return createHmac("sha256", env.INVITATION_LINK_SECRET).update(payload).digest("base64url");
}

/** Compara sem revelar, pelo tempo, quantos caracteres coincidem. */
export function safeEqual(expected: string, received: string) {
  const [a, b] = [Buffer.from(expected), Buffer.from(received)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Os links têm o formato <id>.<assinatura>. */
export function parseSignedToken(token: string) {
  const match = /^([A-Za-z0-9]{1,64})\.([A-Za-z0-9_-]{1,128})$/.exec(token);
  return match ? { id: String(match[1]), signature: String(match[2]) } : null;
}
