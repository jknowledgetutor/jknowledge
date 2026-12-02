"use client"

import { readPendingHistory, clearPendingHistory } from "@/features/analyze/components/analyze-form"
import { savePendingHistoryAction } from "@/server/actions"
import { claimAnonymousMBTIResult } from "@/lib/mbti-claim"

/** Migrate anonymous analyze history + claim MBTI result into the newly-signed-in user. */
export async function migrateAnonymousData() {
  try {
    const pending = readPendingHistory()
    if (pending) {
      await savePendingHistoryAction(pending.facultyId, pending.userScore)
      clearPendingHistory()
    }
    await claimAnonymousMBTIResult()
  } catch { /* best effort */ }
}
