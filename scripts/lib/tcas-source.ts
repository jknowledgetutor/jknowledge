/**
 * TCAS source CSV → normalized rows. Shared by import-tcas.ts and
 * reconcile-tracks.ts so both read the ทปอ sheets with identical rules.
 *
 * Cleaning rules:
 *  1. TCAS64 only: filter Admission1 (Admission2 = raw aggregate scores)
 *  2. Proper CSV parse — handle "1,234" quoted commas
 *  3. Trim + collapse inner whitespace, replace "0" major/detail with ""
 *  4. minScore > 0, maxScore > 0, maxScore <= 100, minScore <= maxScore
 *     (min = max is real data: e.g. a program that admitted one student)
 *  5. Drop GPAX-scale rows (maxScore <= 4) — some TCAS64 Admission1 rows are GPAX, not 0–100
 *  6. TCAS65/67/68: use round-2 scores, fallback round 1; TCAS69: DS, fallback main
 */

import { parse } from "csv-parse/sync"
import { readFileSync } from "fs"
import { join } from "path"
import { normalizeDetail } from "../../src/lib/normalize-faculty"

// ── Types ─────────────────────────────────────────────────────────────────────

export interface NormalizedRow {
  universityName: string
  campus:         string  // วิทยาเขต
  facultyName:    string
  programName:    string
  majorName:      string  // "" if none
  detail:         string  // "" if none
  programCode:    string  // this year's code → stored on TcasScore
  seats:          number
  minScore:       number
  maxScore:       number
  avgScore:       number
  year:           number
}

export type CsvRow = Record<string, string>

// ── Utilities ─────────────────────────────────────────────────────────────────

/** Parse number — strips commas e.g. "1,234" → 1234 */
export function num(val: string | undefined): number {
  if (!val) return 0
  return parseFloat(String(val).replace(/,/g, "").trim()) || 0
}

/** Trim, convert "0" sentinel to empty string */
export function str(val: string | undefined): string {
  if (!val) return ""
  const s = String(val).replace(/\s+/g, " ").trim()
  return s === "0" ? "" : s
}

/** Read and parse CSV with proper RFC 4180 handling */
export function readCsv(filePath: string): CsvRow[] {
  const content = readFileSync(filePath, "utf-8")
  return parse(content, {
    columns:            true,
    skip_empty_lines:   true,
    trim:               true,
    relax_column_count: true,
    bom:                true,
  }) as CsvRow[]
}

/**
 * Faculty identity slug — stable across years.
 * Uses normalizeDetail so verbose "คณะ... ภาคปกติ" and bare "ภาคปกติ" hash to
 * the same slug, preventing duplicate Faculty rows when the detail format
 * changes between TCAS years.
 */
export function makeFacultySlug(
  universityName: string,
  facultyName:    string,
  programName:    string,
  majorName:      string,
  detail:         string
): string {
  const normDetail = normalizeDetail(detail, facultyName)
  return [universityName, facultyName, programName, majorName, normDetail]
    .map(s => s.trim().toLowerCase())
    .join("|")
    .slice(0, 512)
}

/** Generate university slug from Thai name */
export function makeUniversitySlug(name: string): string {
  return name
    .replace(/มหาวิทยาลัย/g, "")
    .replace(/\s+/g, "")
    .slice(0, 20)
    || name.slice(0, 10)
}

/** Detect faculty field from faculty name + program name */
export function detectField(facultyName: string, programName: string): string {
  const text = `${facultyName} ${programName}`
  if (/แพทยศาสตร์/.test(text) && !/ทันต/.test(text) && !/สัตว/.test(text)) return "medicine"
  if (/ทันตแพทย/.test(text))     return "dentistry"
  if (/เภสัช/.test(text))        return "pharmacy"
  if (/พยาบาล/.test(text))       return "nursing"
  if (/วิศวกรรม/.test(text))     return "engineering"
  if (/สถาปัตย/.test(text))      return "architecture"
  if (/นิติ/.test(text))         return "law"
  if (/บัญชี/.test(text))        return "accounting"
  if (/เศรษฐ/.test(text))        return "economics"
  if (/รัฐศาสตร์|รัฐประศาสน/.test(text)) return "political_science"
  if (/บริหาร|พาณิชย/.test(text)) return "business"
  if (/เทคโนโลยีสารสนเทศ|วิทยาการคอมพิวเตอร์|สารสนเทศ/.test(text)) return "ict"
  if (/วิทยาศาสตร์/.test(facultyName)) return "science"
  if (/อักษร|มนุษย|ศิลปศาสตร์|ศิลปกรรม|ภาษา/.test(text)) return "liberal_arts"
  return "other"
}

// ── Per-year normalizers ──────────────────────────────────────────────────────

export function normalize64(rows: CsvRow[]): NormalizedRow[] {
  return rows
    .filter(r => str(r["รูปแบบ"]) === "Admission1")
    .map(r => ({
      universityName: str(r["สถาบัน"]),
      campus:         str(r["วิทยาเขต"]),
      facultyName:    str(r["คณะ"]),
      programName:    str(r["หลักสูตร"]),
      majorName:      str(r["แขนง/วิชาเอก"]),
      detail:         str(r["โครงการ"]),
      programCode:    str(r["รหัสหลักสูตร"]),
      seats:          num(r["รับ"]),
      minScore:       num(r["คะแนนต่ำสุด"]),
      maxScore:       num(r["คะแนนสูงสุด"]),
      avgScore:       0,
      year:           2564,
    }))
}

export function normalize65(rows: CsvRow[]): NormalizedRow[] {
  return rows.map(r => {
    const min1 = num(r["คะแนนต่ำสุด"])
    const max1 = num(r["คะแนนสูงสุด"])
    const min2 = num(r["คะแนนต่ำสุด หลังประมวลผลรอบ 2"])
    const max2 = num(r["คะแนนสูงสุด หลังประมวลผลรอบ 2"])
    return {
      universityName: str(r["university_name"]),
      campus:         str(r["campus_name_th"]),
      facultyName:    str(r["program_lookup_programs.faculty_name_th"]),
      programName:    str(r["program_name_th"]),
      majorName:      str(r["major_name_th"]),
      detail:         str(r["project_name_th"]),
      programCode:    str(r["program_id"]),
      seats:          num(r["รับ"]),
      minScore:       min2 > 0 ? min2 : min1,
      maxScore:       max2 > 0 ? max2 : max1,
      avgScore:       0,
      year:           2565,
    }
  })
}

export function normalize66(rows: CsvRow[]): NormalizedRow[] {
  return rows.map(r => ({
    universityName: str(r["สถาบัน"]),
    campus:         str(r["วิทยาเขต"]),
    facultyName:    str(r["คณะ/สำนักวิชา"]),
    programName:    str(r["ชื่อหลักสูตร"]),
    majorName:      str(r["สาขาวิชา/วิชาเอก"]),
    detail:         str(r["รายละเอียด"]),
    programCode:    str(r["รหัสหลักสูตร"]),
    seats:          num(r["รับ"]),
    minScore:       num(r["คะแนนต่ำสุด"]),
    maxScore:       num(r["คะแนนสูงสุด"]),
    avgScore:       0,
    year:           2566,
  }))
}

export function normalize67(rows: CsvRow[]): NormalizedRow[] {
  return rows.map(r => {
    const min1 = num(r["คะแนนต่ำสุด"])
    const max1 = num(r["คะแนนสูงสุด"])
    const min2 = num(r["คะแนนต่ำสุด หลังประมวลผลรอบ 2"])
    const max2 = num(r["คะแนนสูงสุด หลังประมวลผลรอบ 2"])
    return {
      universityName: str(r["สถาบัน"]),
      campus:         str(r["วิทยาเขต"]),
      facultyName:    str(r["คณะ"]),
      programName:    str(r["หลักสูตร"]),
      majorName:      str(r["สาขา/วิชาเอก"]),
      detail:         str(r["รายละเอียด"]),
      programCode:    str(r["รหัสหลักสูตร"]),
      seats:          num(r["รับ"]),
      minScore:       min2 > 0 ? min2 : min1,
      maxScore:       max2 > 0 ? max2 : max1,
      avgScore:       0,
      year:           2567,
    }
  })
}

export function normalize69(rows: CsvRow[]): NormalizedRow[] {
  // ⚠️ TCAS69: 2 new columns inserted (รหัสสาขา, รหัสโครงการ) before คณะ
  // ⚠️ TCAS69: DS (Direct Score) = final round — use DS scores, fallback to main
  return rows.map(r => {
    const maxMain = num(r["คะแนนสูงสุด"])
    const minMain = num(r["คะแนนต่ำสุด"])
    const maxDS   = num(r["คะแนนสูงสุด DS"])
    const minDS   = num(r["คะแนนต่ำสุด DS"])
    return {
      universityName: str(r["สถาบัน"]),
      campus:         str(r["วิทยาเขต"]),
      facultyName:    str(r["คณะ"]),
      programName:    str(r["หลักสูตร"]),
      majorName:      str(r["สาขา/วิชาเอก"]),
      detail:         str(r["รายละเอียด"]),
      programCode:    str(r["รหัสหลักสูตร"]),
      seats:          num(r["รับ"]),
      minScore:       minDS > 0 ? minDS : minMain,
      maxScore:       maxDS > 0 ? maxDS : maxMain,
      avgScore:       0,
      year:           2569,
    }
  })
}

export function normalize68(rows: CsvRow[]): NormalizedRow[] {
  // ⚠️ TCAS68: คะแนนสูงสุด comes BEFORE คะแนนต่ำสุด in both rounds
  return rows.map(r => {
    const max1 = num(r["คะแนนสูงสุด ประมวลผลครั้งที่ 1"])
    const min1 = num(r["คะแนนต่ำสุด ประมวลผลครั้งที่ 1"])
    const max2 = num(r["คะแนนสูงสุด ประมวลผลครั้งที่ 2"])
    const min2 = num(r["คะแนนต่ำสุด ประมวลผลครั้งที่ 2"])
    return {
      universityName: str(r["สถาบัน"]),
      campus:         str(r["วิทยาเขต"]),
      facultyName:    str(r["คณะ"]),
      programName:    str(r["หลักสูตร"]),
      majorName:      str(r["สาขา/วิชาเอก"]),
      detail:         str(r["รายละเอียด"]),
      programCode:    str(r["รหัสหลักสูตร"]),
      seats:          num(r["รับ"]),
      minScore:       min2 > 0 ? min2 : min1,
      maxScore:       max2 > 0 ? max2 : max1,
      avgScore:       0,
      year:           2568,
    }
  })
}

// ── Global cleaning filter ────────────────────────────────────────────────────

export function clean(rows: NormalizedRow[], year: number): NormalizedRow[] {
  const total   = rows.length
  const dropped = { noCode: 0, noUni: 0, minZero: 0, maxZero: 0, above100: 0, gpaxScale: 0, minGtMax: 0 }

  const result = rows.filter(r => {
    if (!r.programCode)           { dropped.noCode++;   return false }
    if (!r.universityName)        { dropped.noUni++;    return false }
    if (r.minScore <= 0)          { dropped.minZero++;  return false }
    if (r.maxScore <= 0)          { dropped.maxZero++;  return false }
    if (r.maxScore > 100)         { dropped.above100++; return false }
    if (r.maxScore <= 4)          { dropped.gpaxScale++; return false }
    if (r.minScore > r.maxScore)  { dropped.minGtMax++; return false }
    return true
  }).map(r => ({
    ...r,
    avgScore: parseFloat(((r.minScore + r.maxScore) / 2).toFixed(4)),
  }))

  console.log(`  TCAS${year - 2500}: ${total} raw → ${result.length} clean`)
  console.log(`    dropped: noCode=${dropped.noCode} noUni=${dropped.noUni} minZero=${dropped.minZero} maxZero=${dropped.maxZero} above100=${dropped.above100} gpaxScale=${dropped.gpaxScale} minGtMax=${dropped.minGtMax}`)
  return result
}


/** True for consortium-style universities whose programCode changes every year. */
export function isCOTMES(universityName: string): boolean {
  return universityName.includes("กลุ่มสถาบัน")
}

/** Populate facCache with all existing Faculty mappings. */
export const DATA_DIR = join(process.cwd(), "src/data/tcas64-69")

export const FILES = [
  { path: join(DATA_DIR, "TCAS64_maxmin - Sheet1.csv"),                  normalize: normalize64, year: 2564 },
  { path: join(DATA_DIR, "TCAS65_maxmin - Sheet1.csv"),                  normalize: normalize65, year: 2565 },
  { path: join(DATA_DIR, "TCAS66_maxmin - maxmin66.csv"),                normalize: normalize66, year: 2566 },
  { path: join(DATA_DIR, "TCAS67_maxmin - Sheet2.csv"),                  normalize: normalize67, year: 2567 },
  { path: join(DATA_DIR, "T68-stat-r3_2-maxmin-24May25 - Sheet1.csv"),   normalize: normalize68, year: 2568 },
  { path: join(DATA_DIR, "TCAS69-R3-MinMax-25May26 - Sheet1.csv"),       normalize: normalize69, year: 2569 },
]
