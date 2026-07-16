import { prisma } from "@/lib/prisma"

// Daily time-series for the admin dashboard trend chart. Postgres date_trunc
// has no Prisma groupBy equivalent, so this goes raw — same pattern as
// countMinGreaterThanMax in admin-queries.ts.

export type ActivityPoint = { day: string; newUsers: number; predictions: number }

export async function getActivitySeries(days = 30): Promise<ActivityPoint[]> {
  const since = new Date(Date.now() - days * 86_400_000)

  const [userRows, predictionRows] = await Promise.all([
    prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*) AS count
      FROM "User"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day
    `,
    prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*) AS count
      FROM "PredictionHistory"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day
    `,
  ])

  const userMap = new Map(userRows.map((r) => [dayKey(r.day), Number(r.count)]))
  const predictionMap = new Map(predictionRows.map((r) => [dayKey(r.day), Number(r.count)]))

  const series: ActivityPoint[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000)
    const key = dayKey(d)
    series.push({
      day: key,
      newUsers: userMap.get(key) ?? 0,
      predictions: predictionMap.get(key) ?? 0,
    })
  }
  return series
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}
