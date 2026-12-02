"use client"

import { claimMBTIResultAction } from "@/features/mbti/actions/save-result"

export const MBTI_RESULT_KEY = "mbti_result_id"
/** Issued with an anonymous save; required to claim (the id alone is public). */
export const MBTI_CLAIM_TOKEN_KEY = "mbti_claim_token"

/**
 * Pulls the anonymous MBTI result id stored by the quiz (if any) and links it
 * to the now signed-in user. Best-effort — failures are swallowed so the auth
 * flow never blocks on this.
 */
export async function claimAnonymousMBTIResult(): Promise<void> {
  if (typeof window === "undefined") return
  let resultId: string | null = null
  let token: string | null = null
  try {
    resultId = window.localStorage.getItem(MBTI_RESULT_KEY)
    token = window.localStorage.getItem(MBTI_CLAIM_TOKEN_KEY)
  } catch { return }
  if (!resultId || !token) return

  try {
    const res = await claimMBTIResultAction(resultId, token)
    if (res.ok) {
      // Keep the id (quiz shows "your last result"); the token has done its job.
      try { window.localStorage.removeItem(MBTI_CLAIM_TOKEN_KEY) } catch { /* noop */ }
    }
  } catch { /* best effort */ }
}
