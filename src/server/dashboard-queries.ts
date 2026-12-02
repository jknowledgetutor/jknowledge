import { prisma } from "@/lib/prisma"
import { getMBTIProfileByType, getTopFacultiesForType, type MBTIFacultyMatch } from "./mbti-queries"
import type { PredictionHistoryItem } from "./queries"
import type { MBTIProfile } from "@/types/mbti"

export interface DashboardPageData {
  /** `User.name` from the DB (backfilled by ensureUser) — null if not synced yet. */
  dbName:           string | null
  /** Latest 20 analyses for the list */
  history:          PredictionHistoryItem[]
  /** Counts over ALL analyses (not just the 20 listed) */
  counts:           { total: number; high: number; low: number }
  latestMBTI:       { id: string; mbtiType: string; createdAt: Date } | null
  mbtiProfile:      MBTIProfile | null
  mbtiTopFaculties: MBTIFacultyMatch[]
}

const EMPTY: DashboardPageData = {
  dbName: null, history: [], counts: { total: 0, high: 0, low: 0 }, latestMBTI: null, mbtiProfile: null, mbtiTopFaculties: [],
}

/**
 * Single loader for `/dashboard` — replaces the previous 2-wave fetch
 * (currentUser + getDashboardHistory + getLatestMBTIResultForUser, each
 * running its own `prisma.user.findUnique`) with one query for user + predictions,
 * then the latest MBTI result, then its profile + top faculties in parallel.
 * Not cached — user-specific data that changes on every prediction/quiz.
 */
export async function getDashboardPageData(supabaseId: string): Promise<DashboardPageData> {
  const user = await prisma.user.findUnique({
    where:  { supabaseId },
    select: {
      id:   true,
      name: true,
      predictions: {
        take:    20,
        orderBy: { createdAt: "desc" },
        select: {
          id: true, userScore: true, chance: true, gap: true, createdAt: true,
          faculty: {
            select: {
              id: true, name: true, program: true, majorName: true, detail: true,
              university: { select: { name: true, slug: true, color: true } },
            },
          },
        },
      },
    },
  })
  if (!user) return EMPTY

  const history: PredictionHistoryItem[] = user.predictions.map((r) => ({
    id:        r.id,
    userScore: r.userScore,
    chance:    r.chance as "high" | "competitive" | "low",
    gap:       r.gap,
    createdAt: r.createdAt,
    faculty:   r.faculty,
  }))

  // MBTIResult.userId has no Prisma relation to User (see schema.prisma), so this
  // stays a second query — but it reuses `user.id` instead of looking the user up again.
  const [latestMBTI, byChance] = await Promise.all([
    prisma.mBTIResult.findFirst({
      where:   { userId: user.id },
      orderBy: { createdAt: "desc" },
      select:  { id: true, mbtiType: true, createdAt: true },
    }),
    prisma.predictionHistory.groupBy({ by: ["chance"], where: { userId: user.id }, _count: { _all: true } }),
  ])
  const countOf = (c: string) => byChance.find((g) => g.chance === c)?._count._all ?? 0
  const counts = {
    total: byChance.reduce((a, g) => a + g._count._all, 0),
    high:  countOf("high"),
    low:   countOf("low"),
  }

  const [mbtiProfile, mbtiTopFaculties] = latestMBTI
    ? await Promise.all([
        getMBTIProfileByType(latestMBTI.mbtiType),
        getTopFacultiesForType(latestMBTI.mbtiType, 4),
      ])
    : [null, [] as MBTIFacultyMatch[]]

  return { dbName: user.name, history, counts, latestMBTI, mbtiProfile, mbtiTopFaculties }
}
