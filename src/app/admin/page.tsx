import Link from "next/link"
import { getAdminInsights, getDataHealth } from "@/server/admin-queries"
import { getActivitySeries } from "@/server/admin-charts"
import { StatGrid, SectionTitle } from "./_components/stat-grid"
import { RevalidateButtons } from "./_components/revalidate-buttons"
import { ActivityTrendChart } from "./_components/charts/activity-trend-chart"
import { ChanceDistributionChart } from "./_components/charts/chance-distribution-chart"
import { TopFacultiesChart } from "./_components/charts/top-faculties-chart"
import { MbtiDistributionChart } from "./_components/charts/mbti-distribution-chart"
import { ConversionFunnel } from "./_components/conversion-funnel"

// Always render fresh — admin numbers must reflect the live DB, and currentUser()
// already opts this route out of static rendering.
export const dynamic = "force-dynamic"

const CHANCE_LABEL = { high: "โอกาสสูง", competitive: "แข่งขันได้", low: "โอกาสน้อย" } as const

const ACTIVITY_RANGES = [7, 30, 90] as const
type ActivityRange = (typeof ACTIVITY_RANGES)[number]

function parseRange(raw: string | undefined): ActivityRange {
  const n = Number(raw)
  return (ACTIVITY_RANGES as readonly number[]).includes(n) ? (n as ActivityRange) : 30
}

type SearchParams = Promise<{ days?: string }>

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const days = parseRange(params.days)

  const [insights, health, activity] = await Promise.all([
    getAdminInsights(),
    getDataHealth(),
    getActivitySeries(days),
  ])
  const { users, predictions, mbti } = insights

  const avgDuration =
    mbti.avgDurationMs != null ? `${(mbti.avgDurationMs / 1000).toFixed(1)} วิ` : "—"

  const healthIssues =
    health.facultiesNoScores +
    health.facultiesNoWeights +
    health.emptyUniversities +
    health.badMinScore +
    health.minGtMax +
    health.badSeats

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">แดชบอร์ดผู้ดูแลระบบ</h1>
        <p className="mt-1 text-sm text-gray-500">
          ภาพรวมการใช้งานและสุขภาพข้อมูล · เฉพาะผู้ดูแลระบบ
        </p>
      </header>

      {/* ── Users ── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionTitle>ผู้ใช้งาน</SectionTitle>
          <Link href="/admin/users" className="text-sm font-medium text-green-700 hover:underline">
            ดูรายชื่อผู้ใช้ทั้งหมด →
          </Link>
        </div>
        <StatGrid
          stats={[
            { label: "ผู้ใช้ทั้งหมด", value: users.total },
            { label: "ใหม่ 7 วัน", value: users.new7 },
            { label: "ใหม่ 30 วัน", value: users.new30 },
            { label: "วิเคราะห์อย่างน้อย 1 ครั้ง", value: users.active },
          ]}
        />
      </section>

      {/* ── Activity trend ── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <SectionTitle>แนวโน้มกิจกรรม</SectionTitle>
          <div className="flex gap-1 rounded-full bg-gray-100 p-1 text-xs font-medium">
            {ACTIVITY_RANGES.map((r) => (
              <Link
                key={r}
                href={r === 30 ? "/admin" : `/admin?days=${r}`}
                className={
                  r === days
                    ? "rounded-full bg-white px-3 py-1 text-gray-900 shadow-sm"
                    : "rounded-full px-3 py-1 text-gray-500 hover:text-gray-700"
                }
              >
                {r} วัน
              </Link>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <ActivityTrendChart data={activity} />
        </div>
      </section>

      {/* ── Predictions ── */}
      <section className="space-y-4">
        <SectionTitle>การวิเคราะห์คะแนน</SectionTitle>
        <StatGrid
          stats={[
            { label: "ทั้งหมด", value: predictions.total },
            { label: "7 วันล่าสุด", value: predictions.last7 },
            { label: CHANCE_LABEL.high, value: predictions.chance.high },
            { label: CHANCE_LABEL.low, value: predictions.chance.low },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <p className="mb-3 text-sm font-semibold text-gray-700">การกระจายโอกาสรับ</p>
            <ChanceDistributionChart dist={predictions.chance} />
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <p className="mb-3 text-sm font-semibold text-gray-700">คณะที่ถูกวิเคราะห์บ่อยสุด</p>
            <TopFacultiesChart faculties={predictions.topFaculties} />
          </div>
        </div>
      </section>

      {/* ── MBTI ── */}
      <section className="space-y-4">
        <SectionTitle>แบบทดสอบ MBTI</SectionTitle>
        <StatGrid
          stats={[
            { label: "ทำทั้งหมด", value: mbti.total },
            { label: "ไม่ล็อกอิน / ล็อกอิน", value: `${mbti.anonymous} / ${mbti.signedIn}` },
            { label: "ทำไม่ครบ", value: mbti.incomplete, hint: "< 16 ข้อ" },
            { label: "เวลาเฉลี่ย", value: avgDuration },
          ]}
        />
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <p className="mb-3 text-sm font-semibold text-gray-700">การกระจายตามบุคลิก</p>
          <MbtiDistributionChart distribution={mbti.distribution} />
        </div>
      </section>

      {/* ── Conversion funnel ── */}
      <section className="space-y-4">
        <SectionTitle>เส้นทางผู้ใช้</SectionTitle>
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <ConversionFunnel
            stages={[
              { label: "สมัครสมาชิก", count: users.total },
              { label: "วิเคราะห์คะแนนอย่างน้อย 1 ครั้ง", count: users.active },
              { label: "ทำ MBTI (ล็อกอิน)", count: users.didMbti },
            ]}
          />
        </div>
      </section>

      {/* ── Data health ── */}
      <section className="space-y-4">
        <SectionTitle>สุขภาพข้อมูล</SectionTitle>
        <StatGrid
          stats={[
            {
              label: "ปีข้อมูล",
              value: health.yearMin && health.yearMax ? `${health.yearMin}–${health.yearMax}` : "—",
            },
            { label: "คณะไม่มีคะแนน", value: health.facultiesNoScores },
            { label: "คณะไม่มีน้ำหนัก", value: health.facultiesNoWeights },
            { label: "มหาลัยไม่มีคณะ", value: health.emptyUniversities },
          ]}
        />
        <StatGrid
          stats={[
            { label: "คะแนนต่ำสุด ≤ 0", value: health.badMinScore },
            { label: "ต่ำสุด > สูงสุด", value: health.minGtMax },
            { label: "ที่นั่ง ≤ 0", value: health.badSeats },
            { label: "ขาดคะแนนคาดการณ์", value: health.reqMissingEstMin },
          ]}
        />

        {healthIssues > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <HealthSample title="คณะไม่มีคะแนน (ตัวอย่าง)" rows={health.sampleNoScores} />
            <HealthSample title="คณะไม่มีน้ำหนัก (ตัวอย่าง)" rows={health.sampleNoWeights} />
          </div>
        )}
      </section>

      {/* ── Cache ── */}
      <section className="space-y-3">
        <SectionTitle>ล้าง Cache</SectionTitle>
        <p className="text-sm text-gray-500">
          กดหลังอัพเดทข้อมูล (รัน import script) เพื่อให้ข้อมูลใหม่แสดงผลทันที ไม่ต้องรอ cache หมดอายุ
        </p>
        <RevalidateButtons />
      </section>
    </div>
  )
}

function HealthSample({
  title,
  rows,
}: {
  title: string
  rows: { id: string; name: string; university: string }[]
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5">
      <p className="mb-3 text-sm font-semibold text-gray-700">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">ไม่มี</p>
      ) : (
        <ul className="space-y-1 text-sm text-gray-600">
          {rows.map((r) => (
            <li key={r.id} className="truncate">
              {r.university} · {r.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
