import type { Metadata } from "next"
import Header from "@/components/layout/header"
import { SiteFooter } from "@/components/layout/site-footer"
import { AnalyzeSubNav } from "@/components/layout/analyze-sub-nav"
import { AnalyzeForm } from "@/features/analyze/components/analyze-form"
import { getUniversities, getLatestTcasYear } from "@/server/queries"
import { BarChart2 } from "lucide-react"

export const revalidate = 3600

export const metadata: Metadata = {
  // คง "วิเคราะห์คะแนน TCAS" ไว้ใน title เพราะเป็น search keyword จริง — แต่ copy
  // ที่ผู้ใช้เห็นบนหน้าใช้ภาษาที่เป็นมนุษย์กว่า ("เช็กโอกาสติด")
  title: "วิเคราะห์คะแนน TCAS — Jknowledge",
  description: "กรอกคะแนนแล้วรู้เลยว่าคณะที่อยากเข้า มีลุ้นแค่ไหน เทียบจากคะแนนจริงย้อนหลัง 6 ปี",
}

export default async function AnalyzePage() {
  const [universities, latestYear] = await Promise.all([
    getUniversities(),
    getLatestTcasYear(),
  ])

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <AnalyzeSubNav />

      <main className="flex-1 bg-gray-50">
        {/* Page header */}
        <div className="bg-white border-b border-gray-100">
          <div className="mx-auto max-w-4xl px-4 py-8">
            <div className="flex items-center gap-3 mb-1">
              <BarChart2 className="h-6 w-6 text-green-600 flex-shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">เช็กโอกาสสอบติด</h1>
            </div>
            <p className="text-gray-500 text-sm ml-9">
              กรอกคะแนนแล้วดูเลยว่าคณะที่อยากเข้า ลุ้นไหวแค่ไหน — เทียบจากคะแนนจริงย้อนหลัง 6 ปี
            </p>
          </div>
        </div>

        {/* Form + Result */}
        <div className="mx-auto max-w-4xl px-4 py-8">
          <AnalyzeForm universities={universities} filterYear={latestYear ?? undefined} />
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
