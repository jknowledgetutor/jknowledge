// Pure shaping helpers for admin metrics — no Prisma/server imports so they can
// be unit-tested in isolation. admin-queries.ts feeds raw Prisma groupBy results
// through these.

import type { AdmissionChance } from "@/types/tcas"

export type ChanceDistribution = {
  high: number
  competitive: number
  low: number
  total: number
}

/** Fold a Prisma groupBy(["chance"]) result into a fixed-shape distribution. */
export function summarizeChance(
  grouped: { chance: AdmissionChance; _count: { _all: number } }[]
): ChanceDistribution {
  const dist: ChanceDistribution = { high: 0, competitive: 0, low: 0, total: 0 }
  for (const g of grouped) {
    dist[g.chance] = g._count._all
    dist.total += g._count._all
  }
  return dist
}

export type TypeCount = { type: string; count: number }

/** Fold a Prisma groupBy(["mbtiType"]) result into a count-desc sorted list. */
export function summarizeMbti(
  grouped: { mbtiType: string; _count: { _all: number } }[]
): TypeCount[] {
  return grouped
    .map((g) => ({ type: g.mbtiType, count: g._count._all }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
}
