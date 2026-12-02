"use server"

import { getAuthUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { signToken, verifyToken } from "@/lib/signed-token"
import { saveMBTIResult } from "@/server/mbti-queries"
import type { MBTIAnswer, MBTIDimension, MBTIResult } from "@/types/mbti"
import { getOrCreateUserId } from "@/server/ensure-user"
import { RATE_RULES, rateLimit } from "@/server/rate-limit"

export interface SaveResultPayload {
  result:      MBTIResult
  answers:     MBTIAnswer[]
  durationMs:  number
}

export interface SavedQuizResult {
  id:         string
  /** Only for anonymous saves — proves the device that took the quiz may claim it. */
  claimToken: string | null
}

const CLAIM_PURPOSE = "mbti-claim"
const DIMENSIONS = new Set<MBTIDimension>(["EI", "SN", "TF", "JP"])
const MAX_ANSWERS = 100            // the question bank has 60
const MAX_DURATION_MS = 86_400_000 // 24 h

const finite = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max

/** Never trust the client: rebuild the payload from validated fields only. */
function validate(p: SaveResultPayload): SaveResultPayload | null {
  if (!p || typeof p !== "object") return null
  const { result, answers, durationMs } = p
  if (!result || !/^[EI][SN][TF][JP]$/.test(result.type)) return null
  const s = result.scores
  if (!s || !(["E", "I", "S", "N", "T", "F", "J", "P"] as const).every((k) => finite(s[k], 0, 10_000))) return null
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > MAX_ANSWERS) return null
  if (!finite(durationMs, 0, MAX_DURATION_MS)) return null

  const clean: MBTIAnswer[] = []
  for (const a of answers) {
    if (!a || !Number.isInteger(a.questionId) || !DIMENSIONS.has(a.dimension)) return null
    if (![1, 2, 3, 4, 5].includes(a.likert) || typeof a.isReverse !== "boolean") return null
    if (!finite(a.weight, 0, 5) || !finite(a.responseTimeMs, 0, MAX_DURATION_MS)) return null
    clean.push({
      questionId: a.questionId, dimension: a.dimension, likert: a.likert,
      weight: a.weight, isReverse: a.isReverse, responseTimeMs: a.responseTimeMs,
    })
  }
  return {
    result: {
      type: result.type,
      scores: { E: s.E, I: s.I, S: s.S, N: s.N, T: s.T, F: s.F, J: s.J, P: s.P },
    },
    answers: clean,
    durationMs,
  }
}

/**
 * Server Action — persists a completed MBTI quiz result.
 * Links to the signed-in user when available; otherwise saves anonymously
 * and returns a claim token so only this device can claim it after signing in.
 * (The id alone is not enough: it is also the public share URL.)
 */
export async function saveQuizResult(payload: SaveResultPayload): Promise<SavedQuizResult> {
  const valid = validate(payload)
  if (!valid) throw new Error("Invalid quiz result")
  if (!(await rateLimit("mbti-save", RATE_RULES.mbtiSave))) throw new Error("Too many requests")

  const supabaseId = await getAuthUserId()

  const userId = supabaseId ? await getOrCreateUserId(supabaseId) : undefined

  const id = await saveMBTIResult({
    mbtiType:      valid.result.type,
    scores:        valid.result.scores,
    answers:       valid.answers as unknown as Record<string, unknown>[],
    answeredCount: valid.answers.length,
    durationMs:    valid.durationMs,
    userId,
  })
  return { id, claimToken: userId ? null : signToken(CLAIM_PURPOSE, id) }
}

/**
 * Server Action — claim a previously-anonymous MBTI result for the signed-in user.
 * Requires the claim token issued by saveQuizResult (kept in the quiz device's
 * localStorage), so someone who only saw a shared /result/[id] link can't take it.
 */
export async function claimMBTIResultAction(resultId: string, claimToken: string): Promise<{ ok: boolean }> {
  if (!resultId || !verifyToken(CLAIM_PURPOSE, resultId, claimToken)) return { ok: false }
  if (!(await rateLimit("mbti-claim", RATE_RULES.mbtiClaim))) return { ok: false }

  const supabaseId = await getAuthUserId()
  if (!supabaseId) return { ok: false }

  try {
    const userId = await getOrCreateUserId(supabaseId)

    // Only update if it's still anonymous — never overwrite another user's claim
    const updated = await prisma.mBTIResult.updateMany({
      where: { id: resultId, userId: null },
      data:  { userId },
    })
    return { ok: updated.count > 0 }
  } catch {
    return { ok: false }
  }
}
