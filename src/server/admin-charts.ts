import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/admin"
import { shiftDayKey, thaiDayKey, thaiDayStart } from "@/lib/thai-date"

// Daily time-series for the admin dashboard trend chart. Postgres date_trunc
// has no Prisma groupBy equivalent, so this goes raw — same pattern as
// countMinGreaterThanMax in admin-queries.ts.

export type ActivityPoint = { day: string; newUsers: number; predictions: number }

export async function getActivitySeries(days = 30): Promise<ActivityPoint[]> {
  // Defense in depth: the /admin layout also checks, but layouts don't re-run on
  // client navigation and these functions return user data (emails).
  await requireAdmin()
  // Day buckets follow the Thai calendar: createdAt is stored as UTC
  // (timestamp without time zone), so shift it to Asia/Bangkok before truncating.
  const today = thaiDayKey(new Date())
  const since = thaiDayStart(shiftDayKey(today, days - 1))

  const [userRows, predictionRows] = await Promise.all([
    prisma.$queryRaw<{ day: string; count: bigint }[]>`
      SELECT to_char(date_trunc('day', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day, COUNT(*) AS count
      FROM "User"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day
    `,
    prisma.$queryRaw<{ day: string; count: bigint }[]>`
      SELECT to_char(date_trunc('day', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day, COUNT(*) AS count
      FROM "PredictionHistory"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day
    `,
  ])

  const userMap = new Map(userRows.map((r) => [r.day, Number(r.count)]))
  const predictionMap = new Map(predictionRows.map((r) => [r.day, Number(r.count)]))

  const series: ActivityPoint[] = []
  for (let i = days - 1; i >= 0; i--) {
    const key = shiftDayKey(today, i)
    series.push({
      day: key,
      newUsers: userMap.get(key) ?? 0,
      predictions: predictionMap.get(key) ?? 0,
    })
  }
  return series
}

