import "server-only"
import { createHmac, timingSafeEqual } from "crypto"

/**
 * Small HMAC tokens for things a client must hold but must not be able to forge:
 * the e-book entitlement cookie and the anonymous-MBTI claim token. Keyed with
 * the server-only Supabase secret (already required in every environment) and
 * a purpose label, so a token for one purpose never verifies for another.
 */
function key(): string {
  const k = process.env.SUPABASE_SECRET_KEY
  if (!k) throw new Error("SUPABASE_SECRET_KEY is not set")
  return k
}

export function signToken(purpose: string, value: string): string {
  return createHmac("sha256", key()).update(`${purpose}:${value}`).digest("base64url")
}

/** Constant-time string comparison (no early exit on the first differing byte). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function verifyToken(purpose: string, value: string, token: string | null | undefined): boolean {
  return !!token && safeEqual(token, signToken(purpose, value))
}
