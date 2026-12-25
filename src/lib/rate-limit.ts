import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

interface RateLimitRule {
  max: number;
  windowSeconds: number;
}

/** Conta uma tentativa de forma atômica. Devolve false quando o limite já foi atingido. */
export async function consumeRateLimit(key: string, { max, windowSeconds }: RateLimitRule) {
  const now = BigInt(Date.now());
  const windowStart = now - BigInt(windowSeconds * 1000);

  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN ${now} ELSE "RateLimit"."lastRequest" END
    RETURNING "count"
  `;

  return (row?.count ?? 0) <= max;
}

export async function clearRateLimit(key: string) {
  await db.rateLimit.deleteMany({ where: { key } });
}

export function getClientIp(headers: Headers) {
  // Na Vercel, o primeiro endereço de x-forwarded-for é definido pela própria plataforma.
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
}
