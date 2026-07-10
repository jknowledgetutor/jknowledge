"use server"

import { prisma } from "@/lib/prisma"
import { getMBTIProfileByType } from "@/server/mbti-queries"

export interface LastMBTIResultSummary {
  id: string
  type: string
  nickname: string
}

/**
 * Server Action — looks up a previously-saved MBTI result by id (the id the
 * quiz stores in localStorage after finishing). Powers the "ดูผลอีกครั้ง"
 * resume banner on the intro screen so guests don't have to retake the quiz
 * just because they navigated away.
 */
export async function getLastMBTIResultAction(id: string): Promise<LastMBTIResultSummary | null> {
  if (!id) return null

  const result = await prisma.mBTIResult.findUnique({
    where:  { id },
    select: { id: true, mbtiType: true },
  })
  if (!result) return null

  const profile = await getMBTIProfileByType(result.mbtiType)
  if (!profile) return null

  return { id: result.id, type: result.mbtiType, nickname: profile.nickname }
}
