import "server-only"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"

/**
 * Fixed-window rate limiting backed by the RateLimit table (Vercel runs many
 * instances, so an in-memory counter would not hold). One atomic upsert per
 * check: increment, or start a new window once the old one has expired.
 */
export interface RateRule {
  limit:     number
  windowSec: number
}

export const RATE_RULES = {
  /** Anonymous MBTI saves — a person retaking the quiz stays far below this */
  mbtiSave:  { limit: 20, windowSec: 3600 },
  mbtiClaim: { limit: 20, windowSec: 3600 },
  /** QR secret guesses */
  ebookQr:   { limit: 10, windowSec: 600 },
  /** Saving an analysis done while signed out, replayed after sign-in */
  pendingHistory: { limit: 30, windowSec: 3600 },
} satisfies Record<string, RateRule>

/** First hop of x-forwarded-for (set by Vercel), else x-real-ip. */
export function ipFrom(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown"
}

/**
 * true = allowed. Fails open: if the limiter's own query fails, the request
 * goes through (a limiter outage must not take the site down) and it is logged.
 */
export async function rateLimit(bucket: string, rule: RateRule, ip?: string): Promise<boolean> {
  const key = `${bucket}:${ip ?? ipFrom(await headers())}`.slice(0, 200)
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt")
      VALUES (${key}, 1, now() + make_interval(secs => ${rule.windowSec}))
      ON CONFLICT ("key") DO UPDATE SET
        "count"   = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
      RETURNING "count"`
    // ponytail: probabilistic sweep of stale rows; move to a cron if the table grows
    if (Math.random() < 0.01) {
      prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < now() - interval '1 day'`.catch(() => {})
    }
    return Number(rows[0]?.count ?? 0) <= rule.limit
  } catch (e) {
    console.error("[rate-limit] check failed — allowing request", e)
    return true
  }
}
