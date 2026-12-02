import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/admin"
import {
  summarizeChance,
  summarizeMbti,
  type ChanceDistribution,
  type TypeCount,
} from "./admin-metrics"

// Admin dashboard data. NOT cached — admins want live numbers, and these pages
// are gated + low-traffic. Each function fans out with Promise.all to keep
// wall-clock time low. Mirrors the groupBy/aggregate/_count patterns in
// src/server/queries.ts (e.g. getProfilePageData).

const DAY_MS = 86_400_000
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS)

// ── Insights ──────────────────────────────────────────────────────────────────

export type AdminInsights = {
  users: { total: number; new7: number; new30: number; active: number; didMbti: number }
  predictions: {
    total: number
    last7: number
    chance: ChanceDistribution
    topFaculties: { facultyId: string; name: string; university: string; count: number }[]
  }
  mbti: {
    total: number
    anonymous: number
    signedIn: number
    incomplete: number
    avgDurationMs: number | null
    distribution: TypeCount[]
  }
}

export async function getAdminInsights(): Promise<AdminInsights> {
  // Defense in depth: the /admin layout also checks, but layouts don't re-run on
  // client navigation and these functions return user data (emails).
  await requireAdmin()
  const [
    totalUsers,
    newUsers7,
    newUsers30,
    activeUsers,
    totalPredictions,
    predictions7,
    chanceGrouped,
    topFacultyGrouped,
    totalMbti,
    anonMbti,
    mbtiGrouped,
    mbtiIncomplete,
    mbtiDuration,
    mbtiSignedInUsers,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: daysAgo(7) } } }),
    prisma.user.count({ where: { createdAt: { gte: daysAgo(30) } } }),
    prisma.user.count({ where: { predictions: { some: {} } } }),
    prisma.predictionHistory.count(),
    prisma.predictionHistory.count({ where: { createdAt: { gte: daysAgo(7) } } }),
    prisma.predictionHistory.groupBy({ by: ["chance"], _count: { _all: true } }),
    prisma.predictionHistory.groupBy({
      by: ["facultyId"],
      _count: { facultyId: true },
      orderBy: { _count: { facultyId: "desc" } },
      take: 10,
    }),
    prisma.mBTIResult.count(),
    prisma.mBTIResult.count({ where: { userId: null } }),
    prisma.mBTIResult.groupBy({ by: ["mbtiType"], _count: { _all: true } }),
    prisma.mBTIResult.count({ where: { answeredCount: { lt: 16 } } }),
    prisma.mBTIResult.aggregate({ _avg: { durationMs: true } }),
    // MBTIResult has no FK relation to User — distinct signed-in userIds for
    // the conversion-funnel stage count.
    // Count in Postgres instead of loading every signed-in row just to take .length
    prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(DISTINCT "userId") AS n FROM "MBTIResult" WHERE "userId" IS NOT NULL`,
  ])

  // Resolve faculty names for the top-analyzed list in one extra roundtrip.
  const facultyIds = topFacultyGrouped.map((g) => g.facultyId)
  const faculties = facultyIds.length
    ? await prisma.faculty.findMany({
        where: { id: { in: facultyIds } },
        select: { id: true, name: true, university: { select: { shortName: true } } },
      })
    : []
  const fmap = new Map(faculties.map((f) => [f.id, f]))
  const topFaculties = topFacultyGrouped.map((g) => ({
    facultyId: g.facultyId,
    count: g._count.facultyId,
    name: fmap.get(g.facultyId)?.name ?? "—",
    university: fmap.get(g.facultyId)?.university.shortName ?? "—",
  }))

  return {
    users: {
      total: totalUsers,
      new7: newUsers7,
      new30: newUsers30,
      active: activeUsers,
      didMbti: Number(mbtiSignedInUsers[0]?.n ?? 0),
    },
    predictions: {
      total: totalPredictions,
      last7: predictions7,
      chance: summarizeChance(chanceGrouped),
      topFaculties,
    },
    mbti: {
      total: totalMbti,
      anonymous: anonMbti,
      signedIn: totalMbti - anonMbti,
      incomplete: mbtiIncomplete,
      avgDurationMs: mbtiDuration._avg.durationMs ?? null,
      distribution: summarizeMbti(mbtiGrouped),
    },
  }
}

// ── Data health ────────────────────────────────────────────────────────────────

export type FacultySample = { id: string; name: string; university: string }

export type DataHealth = {
  yearMin: number | null
  yearMax: number | null
  facultiesNoScores: number
  facultiesNoWeights: number
  emptyUniversities: number
  badMinScore: number
  minGtMax: number
  badSeats: number
  reqMissingEstMin: number
  sampleNoScores: FacultySample[]
  sampleNoWeights: FacultySample[]
}

const sampleSelect = {
  take: 8,
  select: { id: true, name: true, university: { select: { shortName: true } } },
} as const

export async function getDataHealth(): Promise<DataHealth> {
  // Defense in depth: the /admin layout also checks, but layouts don't re-run on
  // client navigation and these functions return user data (emails).
  await requireAdmin()
  const [
    yearAgg,
    facultiesNoScores,
    facultiesNoWeights,
    emptyUniversities,
    badMinScore,
    badSeats,
    reqMissingEstMin,
    sampleNoScoresRows,
    sampleNoWeightsRows,
    minGtMax,
  ] = await Promise.all([
    prisma.tcasScore.aggregate({ _min: { year: true }, _max: { year: true } }),
    prisma.faculty.count({ where: { scores: { none: {} } } }),
    prisma.faculty.count({ where: { requirement: null } }),
    prisma.university.count({ where: { faculties: { none: {} } } }),
    prisma.tcasScore.count({ where: { minScore: { lte: 0 } } }),
    prisma.tcasScore.count({ where: { seats: { lte: 0 } } }),
    prisma.facultyRequirement.count({ where: { estMinScore: null } }),
    prisma.faculty.findMany({ where: { scores: { none: {} } }, ...sampleSelect }),
    prisma.faculty.findMany({ where: { requirement: null }, ...sampleSelect }),
    // Cross-column comparison Prisma's where can't express — count via raw SQL.
    countMinGreaterThanMax(),
  ])

  const toSample = (rows: typeof sampleNoScoresRows): FacultySample[] =>
    rows.map((f) => ({ id: f.id, name: f.name, university: f.university.shortName }))

  return {
    yearMin: yearAgg._min.year ?? null,
    yearMax: yearAgg._max.year ?? null,
    facultiesNoScores,
    facultiesNoWeights,
    emptyUniversities,
    badMinScore,
    minGtMax,
    badSeats,
    reqMissingEstMin,
    sampleNoScores: toSample(sampleNoScoresRows),
    sampleNoWeights: toSample(sampleNoWeightsRows),
  }
}

/** minScore > maxScore is a column-vs-column check; do it in SQL. Returns 0 on error. */
async function countMinGreaterThanMax(): Promise<number> {
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count
      FROM "TcasScore"
      WHERE "maxScore" IS NOT NULL AND "minScore" > "maxScore"
    `
    return rows[0]?.count ?? 0
  } catch {
    return 0
  }
}
