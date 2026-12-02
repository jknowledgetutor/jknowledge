"use server"

import { getAuthUserId } from "@/lib/auth"
import {
  getMBTIRecommendationsWithPredictions,
  type MBTIMatchWithUserPrediction,
} from "@/server/mbti-queries"
import { ALL_MBTI_TYPES } from "@/server/mbti-matching"
import type { MBTIType } from "@/types/mbti"

const MAX_MBTI_RECOMMENDATIONS = 20

/**
 * Server Action — returns the user's MBTI recommendations cross-referenced
 * with their prior /analyze predictions. Returns null when user is anonymous
 * (UI then falls back to the standard recommendation list).
 */
export async function getMBTIInsightsAction(
  type:  string,
  limit: number = 6
): Promise<MBTIMatchWithUserPrediction[] | null> {
  if (!ALL_MBTI_TYPES.includes(type as MBTIType)) return null

  const supabaseId = await getAuthUserId()
  if (!supabaseId) return null

  const cappedLimit = Math.min(Math.max(limit, 1), MAX_MBTI_RECOMMENDATIONS)
  return getMBTIRecommendationsWithPredictions(type, supabaseId, cappedLimit)
}
