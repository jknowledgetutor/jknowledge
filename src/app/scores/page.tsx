import type { Metadata } from "next"
import Header from "@/components/layout/header"
import { SiteFooter } from "@/components/layout/site-footer"
import { UniversityGrid } from "@/features/scores/components/university-grid"
import { getUniversitiesWithStats } from "@/server/queries"
import { Landmark } from "lucide-react"

export const metadata: Metadata = {
  title: "คะแนน TCAS ย้อนหลัง — Jknowledge",
  description:
    "ข้อมูลคะแนนตัดสิทธิ์ TCAS ย้อนหลัง 6 ปี จากทุกมหาวิทยาลัยชั้นนำ เปรียบเทียบแนวโน้มคะแนน TCAS64–69",
}

export const revalidate = 3600

export default async function ScoresPage() {
  const universities = await getUniversitiesWithStats()

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-gray-50">
        {/* Hero */}
        <div className="bg-white border-b border-gray-100">
          <div className="mx-auto max-w-5xl px-4 py-10">
            <div className="flex items-center gap-3 mb-2">
              <Landmark className="h-7 w-7 text-gray-600 flex-shrink-0" />
              <h1
                className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-[2rem] sm:leading-[1.15]"
                style={{ letterSpacing: "-0.025em" } as React.CSSProperties}
              >
                คะแนน TCAS ย้อนหลัง
              </h1>
            </div>
            <p className="ml-10 text-sm text-gray-600 sm:text-[15px]">
              ข้อมูลคะแนน TCAS64–69 จาก{" "}
              <strong className="font-bold text-gray-900 tabular-nums">{universities.length}</strong>{" "}
              มหาวิทยาลัย
            </p>
            <div className="mt-4 ml-12 flex flex-wrap gap-2">
              {[64, 65, 66, 67, 68, 69].map((y, i) => (
                <span
                  key={y}
                  style={{ "--i": i } as React.CSSProperties}
                  className="motion-safe:animate-chip-enter rounded-full border border-green-100 bg-green-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-green-700"
                >
                  TCAS{y}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Grid + Search */}
        <div className="mx-auto max-w-5xl px-4 py-8">
          <UniversityGrid universities={universities} />
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
