import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/admin"

// Paginated user list for /admin/users. Mirrors the uncached, fan-out-with-
// Promise.all style of admin-queries.ts — admin pages are low-traffic and
// must show live data.

export const USERS_PAGE_SIZE = 20

export type AdminUserRow = {
  id: string
  email: string | null
  name: string | null
  createdAt: Date
  predictionCount: number
  mbtiCount: number
}

export type AdminUserList = {
  rows: AdminUserRow[]
  total: number
  page: number
  pageSize: number
}

export async function getUserList(opts: { page?: number; search?: string } = {}): Promise<AdminUserList> {
  // Defense in depth: the /admin layout also checks, but layouts don't re-run on
  // client navigation and these functions return user data (emails).
  await requireAdmin()
  const pageSize = USERS_PAGE_SIZE
  const page = Math.max(1, opts.page ?? 1)
  const search = opts.search?.trim()

  const where = search
    ? {
        OR: [
          { email: { contains: search, mode: "insensitive" as const } },
          { name: { contains: search, mode: "insensitive" as const } },
        ],
      }
    : {}

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        _count: { select: { predictions: true } },
      },
    }),
  ])

  // MBTIResult has no FK relation to User (userId is nullable, matches only
  // when signed in), so its per-user count needs a separate groupBy.
  const userIds = users.map((u) => u.id)
  const mbtiGrouped = userIds.length
    ? await prisma.mBTIResult.groupBy({
        by: ["userId"],
        where: { userId: { in: userIds } },
        _count: { _all: true },
      })
    : []
  const mbtiMap = new Map(mbtiGrouped.map((g) => [g.userId, g._count._all]))

  const rows: AdminUserRow[] = users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    createdAt: u.createdAt,
    predictionCount: u._count.predictions,
    mbtiCount: mbtiMap.get(u.id) ?? 0,
  }))

  return { rows, total, page, pageSize }
}
