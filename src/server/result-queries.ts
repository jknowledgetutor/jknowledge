import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { getMBTIProfileByType } from "@/server/mbti-queries"

/**
 * Request-scoped loader for /result/[id] — `generateMetadata()` and the page
 * component both need result + profile; `cache()` collapses them into one
 * Prisma round-trip per request instead of two.
 */
export const getResultPageData = cache(async (id: string) => {
  const result = await prisma.mBTIResult.findUnique({
    where:  { id },
    select: { id: true, mbtiType: true, scores: true, createdAt: true },
  })
  if (!result) return null

  const profile = await getMBTIProfileByType(result.mbtiType)
  if (!profile) return null

  return { result, profile }
})
