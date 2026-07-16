import Link from "next/link"
import type { Metadata } from "next"
import { getUserList } from "@/server/admin-users"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "ผู้ใช้งาน — Admin",
  robots: { index: false, follow: false },
}

const dateFormatter = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" })

type SearchParams = Promise<{ page?: string; q?: string }>

export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const search = params.q ?? ""

  const { rows, total, pageSize } = await getUserList({ page, search })
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const pageHref = (p: number) => {
    const qs = new URLSearchParams()
    if (search) qs.set("q", search)
    if (p > 1) qs.set("page", String(p))
    const query = qs.toString()
    return query ? `/admin/users?${query}` : "/admin/users"
  }

  return (
    <div className="space-y-6">
      <header>
        <Link href="/admin" className="text-sm font-medium text-green-700 hover:underline">
          ← กลับแดชบอร์ด
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">ผู้ใช้งาน</h1>
        <p className="mt-1 text-sm text-gray-500">ทั้งหมด {total.toLocaleString("th-TH")} คน</p>
      </header>

      <form method="get" className="flex gap-2">
        <input
          type="text"
          name="q"
          defaultValue={search}
          placeholder="ค้นหาด้วยอีเมลหรือชื่อ"
          className="w-full max-w-sm rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-green-400 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
        >
          ค้นหา
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-medium uppercase text-gray-400">
              <th className="px-4 py-3">อีเมล</th>
              <th className="px-4 py-3">ชื่อ</th>
              <th className="px-4 py-3">สมัครเมื่อ</th>
              <th className="px-4 py-3 text-right">วิเคราะห์คะแนน</th>
              <th className="px-4 py-3 text-right">MBTI</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  ไม่พบผู้ใช้
                </td>
              </tr>
            ) : (
              rows.map((u) => (
                <tr key={u.id} className="border-b border-gray-50 last:border-0">
                  <td className="max-w-[220px] truncate px-4 py-3 text-gray-700">{u.email ?? "—"}</td>
                  <td className="max-w-[160px] truncate px-4 py-3 text-gray-700">{u.name ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-500">{dateFormatter.format(u.createdAt)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900">
                    {u.predictionCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900">
                    {u.mbtiCount}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <Link
            href={pageHref(page - 1)}
            aria-disabled={page <= 1}
            className={
              page <= 1
                ? "pointer-events-none text-gray-300"
                : "font-medium text-green-700 hover:underline"
            }
          >
            ← ก่อนหน้า
          </Link>
          <span className="text-gray-500">
            หน้า {page} / {totalPages}
          </span>
          <Link
            href={pageHref(page + 1)}
            aria-disabled={page >= totalPages}
            className={
              page >= totalPages
                ? "pointer-events-none text-gray-300"
                : "font-medium text-green-700 hover:underline"
            }
          >
            ถัดไป →
          </Link>
        </div>
      )}
    </div>
  )
}
