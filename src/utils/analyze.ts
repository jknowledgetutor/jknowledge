import type { AdmissionChance, AdmissionResult, FacultyWithScores, YearlyScore } from "@/types/tcas"

/** จำนวนปีล่าสุด (ที่มีข้อมูล) ที่ใช้หาเกณฑ์ "โอกาสสูง" */
export const HIGH_CHANCE_WINDOW = 3

/**
 * เกณฑ์ "โอกาสสูง" = คะแนนต่ำสุดที่สูงที่สุดใน 3 ปีล่าสุดที่มีข้อมูล
 * (สูงกว่าคะแนนต่ำสุดทุกปีที่ผ่านมา) — ใช้ข้อมูลจริงล้วน ไม่มีค่าที่คำนวณขึ้นเอง
 * คืน null เมื่อมีข้อมูลน้อยกว่า 2 ปี: ข้อมูลปีเดียวไม่พอจะบอกว่า "สูง"
 */
export function getHighChanceThreshold(
  scores: Pick<YearlyScore, "year" | "minScore">[]
): number | null {
  const recent = [...scores].sort((a, b) => b.year - a.year).slice(0, HIGH_CHANCE_WINDOW)
  if (recent.length < 2) return null
  return Math.max(...recent.map((s) => s.minScore))
}

/**
 * คำนวณโอกาสรับ (ประมาณการ) จากคะแนนผู้ใช้เทียบกับข้อมูลย้อนหลัง
 *  - high:        ≥ เกณฑ์โอกาสสูง (getHighChanceThreshold)
 *  - competitive: ≥ คะแนนต่ำสุดปีล่าสุด
 *  - low:         ต่ำกว่าคะแนนต่ำสุดปีล่าสุด
 */
export function calculateAdmissionChance(
  userScore: number,
  latestMinScore: number,
  highThreshold: number | null
): AdmissionChance {
  if (highThreshold !== null && userScore >= highThreshold) return "high"
  if (userScore >= latestMinScore) return "competitive"
  return "low"
}

/** สร้างผลวิเคราะห์จากคณะ + คะแนนผู้ใช้ — null ถ้าคณะไม่มีข้อมูลคะแนน */
export function buildAdmissionResult(
  faculty: FacultyWithScores,
  userScore: number
): AdmissionResult | null {
  if (faculty.scores.length === 0) return null
  const latest = [...faculty.scores].sort((a, b) => b.year - a.year)[0]
  const highChanceThreshold = getHighChanceThreshold(faculty.scores)
  return {
    faculty,
    userScore,
    chance: calculateAdmissionChance(userScore, latest.minScore, highChanceThreshold),
    gap: userScore - latest.minScore,
    latestYear: latest.year,
    latestMinScore: latest.minScore,
    highChanceThreshold,
    latestMaxScore: latest.maxScore,
    latestSeats: latest.seats,
    trend: calculateTrend(faculty.scores),
  }
}

/**
 * คำนวณแนวโน้มคะแนน (เพิ่ม / ลด / คงที่)
 */
export function calculateTrend(scores: YearlyScore[]): "rising" | "falling" | "stable" {
  if (scores.length < 2) return "stable"
  const sorted = [...scores].sort((a, b) => a.year - b.year)
  // เปรียบ 2 ปีล่าสุดเท่านั้น — นักเรียนสนใจทิศทางปัจจุบัน ไม่ใช่ภาพรวม 6 ปี
  const prev = sorted[sorted.length - 2].minScore
  const last = sorted[sorted.length - 1].minScore
  const diff = last - prev
  if (diff > 1.5) return "rising"
  if (diff < -1.5) return "falling"
  return "stable"
}

/**
 * Config ครบสำหรับแต่ละระดับโอกาสรับ — label + Tailwind color classes
 */
export const CHANCE_CONFIG: Record<
  AdmissionChance,
  { label: string; bg: string; text: string; border: string }
> = {
  high:        { label: "โอกาสสูง",   bg: "bg-green-50",  text: "text-green-700",  border: "border-green-200" },
  competitive: { label: "แข่งขันได้", bg: "bg-yellow-50", text: "text-yellow-700", border: "border-yellow-200" },
  // โอกาสน้อย = เป้าที่ต้องพุ่งไป ไม่ใช่สัญญาณเตือนภัย — ใช้โทน slate สงบ ไม่ตัดสิน (North Star "The First Friend")
  low:         { label: "โอกาสน้อย", bg: "bg-slate-50",  text: "text-slate-600",  border: "border-slate-200" },
}
