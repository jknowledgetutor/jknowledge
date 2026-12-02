// ============================================================
// TCAS Types — Jknowledge
// ============================================================

export type AdmissionChance = "high" | "competitive" | "low"

// ── University ────────────────────────────────────────────────────────────────

export interface University {
  id: string
  slug: string       // e.g. "cu", "tu"
  name: string       // ชื่อเต็ม
  shortName: string  // ชื่อย่อ
  location: string   // จังหวัดที่ตั้ง
  color: string      // hex สีประจำมหาวิทยาลัย
  logoUrl?: string   // URL โลโก้ (optional)
}

/** University + stats สำหรับ /scores grid */
export interface UniversityWithStats extends University {
  facultyCount: number
  latestYear: number | null
}

// ── Faculty ───────────────────────────────────────────────────────────────────

export interface Faculty {
  id: string
  universityId: string
  slug?: string      // programName[:majorName][:detail]
  name: string       // ชื่อคณะ เช่น "คณะแพทยศาสตร์"
  program: string    // ชื่อหลักสูตร
  majorName?: string // แขนง / วิชาเอก (ถ้ามี)
  detail?: string    // รายละเอียด/โครงการ (ถ้ามี)
  campus?: string    // วิทยาเขต (campusLabel — "" / undefined = วิทยาเขตหลัก)
  field: FacultyField
}

/** Option shown in faculty pickers (analyze + compare) */
export type FacultyOption = Pick<Faculty, "id" | "name" | "program" | "majorName" | "detail" | "campus">

/** Faculty summary สำหรับ list ใน /scores/[uni] */
export interface FacultyPreview {
  id: string
  slug: string
  name: string
  program: string
  campus?: string
  majorName?: string
  detail?: string
  field: FacultyField
  latestYear: number | null
  latestMinScore: number | null
  latestSeats: number | null
  scoreCount: number   // จำนวนปีที่มีข้อมูล
}

// ── FacultyField ──────────────────────────────────────────────────────────────
// ตรงกับ enum ใน Prisma schema (underscore format)

export type FacultyField =
  | "medicine"
  | "engineering"
  | "law"
  | "accounting"
  | "nursing"
  | "economics"
  | "liberal_arts"
  | "science"
  | "political_science"
  | "architecture"
  | "dentistry"
  | "pharmacy"
  | "ict"
  | "business"
  | "other"

// ── Scores ────────────────────────────────────────────────────────────────────

export interface YearlyScore {
  year: number       // ปี พ.ศ. เช่น 2567
  minScore: number   // คะแนนต่ำสุด (0–100)
  maxScore?: number  // คะแนนสูงสุด (0–100, อาจไม่มีข้อมูล)
  seats?: number     // จำนวนที่นั่ง (อาจไม่มีข้อมูล)
}

export interface FacultyWithScores extends Faculty {
  scores: YearlyScore[]
  university: University
  /** /analyze/major slug — computed from the raw DB row (not the display program) */
  majorSlug: string
}

// ── Faculty Requirement (weights จาก mytcas) ──────────────────────────────────

export interface RequirementData {
  year:        number                   // ปี พ.ศ. ที่ weights อ้างอิง
  weights:     Record<string, unknown>  // { "tgat1": 30, "cal_type": "1", "cal_score_sum": 40, ... }
  estMinScore: number | null
}

// ── Admission Result ──────────────────────────────────────────────────────────

export interface AdmissionResult {
  faculty: FacultyWithScores
  userScore: number
  chance: AdmissionChance
  gap: number
  latestYear: number
  latestMinScore: number
  /** เกณฑ์ "โอกาสสูง" (ประมาณการ) — null เมื่อข้อมูลน้อยกว่า 2 ปี ดู getHighChanceThreshold */
  highChanceThreshold: number | null
  latestMaxScore?: number
  latestSeats?: number
  trend: "rising" | "falling" | "stable"
}

// ── Compare (Phase 1) ─────────────────────────────────────────────────────────
// One entry per slot in the compare table. `result` is hydrated by
// getMultipleAnalysisAction; null until the user has entered a score.

export interface CompareEntry {
  facultyId: string
  userScore: number | null
  result: AdmissionResult | null
}

export const COMPARE_MIN_SLOTS = 2
export const COMPARE_MAX_SLOTS = 4
