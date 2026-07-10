"use server"

import {
  getTopFacultiesForType,
  type MBTIFacultyMatch,
} from "@/server/mbti-queries"
import { ALL_MBTI_TYPES } from "@/server/mbti-matching"
import type { MBTIType } from "@/types/mbti"

const MAX_MBTI_RECOMMENDATIONS = 20

/**
 * Server Action — fetch top faculty recommendations for a given MBTI type.
 * Called from the client-side result card after quiz completion.
 */
export async function getTopFacultiesAction(
  type:  string,
  limit: number = 8
): Promise<MBTIFacultyMatch[]> {
  if (!ALL_MBTI_TYPES.includes(type as MBTIType)) return []

  const cappedLimit = Math.min(Math.max(limit, 1), MAX_MBTI_RECOMMENDATIONS)
  return getTopFacultiesForType(type, cappedLimit)
}
