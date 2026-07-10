import { getAdminInsights, getDataHealth } from "@/server/admin-queries"
import { StatGrid, SectionTitle } from "./_components/stat-grid"
import { RevalidateButtons } from "./_components/revalidate-buttons"

// Always render fresh — admin numbers must reflect the live DB, and currentUser()
// already opts this route out of static rendering.
export const dynamic = "force-dynamic"

const CHANCE_LABEL = { high: "โอกาสสูง", competitive: "แข่งขันได้", low: "โอกาสน้อย" } as const

export default async function AdminPage() {
  const [insights, health] = await Promise.all([getAdminInsights(), getDataHealth()])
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
      <section>
        <SectionTitle>ผู้ใช้งาน</SectionTitle>
        <StatGrid
          stats={[
            { label: "ผู้ใช้ทั้งหมด", value: users.total },
            { label: "ใหม่ 7 วัน", value: users.new7 },
            { label: "ใหม่ 30 วัน", value: users.new30 },
            { label: "วิเคราะห์อย่างน้อย 1 ครั้ง", value: users.active },
          ]}
        />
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
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <p className="mb-3 text-sm font-semibold text-gray-700">คณะที่ถูกวิเคราะห์บ่อยสุด</p>
          {predictions.topFaculties.length === 0 ? (
            <p className="text-sm text-gray-400">ยังไม่มีข้อมูล</p>
          ) : (
            <ol className="space-y-1.5">
              {predictions.topFaculties.map((f, i) => (
                <li key={f.facultyId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-gray-700">
                    <span className="mr-2 tabular-nums text-gray-400">{i + 1}.</span>
                    {f.university} · {f.name}
                  </span>
                  <span className="tabular-nums font-semibold text-gray-900">{f.count}</span>
                </li>
              ))}
            </ol>
          )}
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
          {mbti.distribution.length === 0 ? (
            <p className="text-sm text-gray-400">ยังไม่มีข้อมูล</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {mbti.distribution.map((d) => (
                <span
                  key={d.type}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1 text-xs"
                >
                  <span className="font-semibold text-gray-700">{d.type}</span>
                  <span className="tabular-nums text-gray-500">{d.count}</span>
                </span>
              ))}
            </div>
          )}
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
