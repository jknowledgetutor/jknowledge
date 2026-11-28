/**
 * TCAS Import Script — นำเข้าข้อมูลจริงจาก ทปอ (TCAS64–69)
 * Run: npx tsx scripts/import-tcas.ts
 *
 * CSV parsing + cleaning rules live in ./lib/tcas-source.ts (shared with
 * reconcile-tracks.ts). Faculty identity: see lookupCache / upsertFaculty below.
 * NOTE: this script does not yet split admission tracks (D2) — use
 * reconcile-tracks.ts to plan that change.
 */

import { config } from "dotenv"
config({ path: ".env.local" })

import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { looseFacultyKey, normalizeMajor } from "../src/lib/normalize-faculty"
import {
  FILES, clean, detectField, isCOTMES, makeFacultySlug, makeUniversitySlug, readCsv,
  type NormalizedRow,
} from "./lib/tcas-source"

// ── Prisma setup ──────────────────────────────────────────────────────────────

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

// ── DB upsert helpers ─────────────────────────────────────────────────────────

const uniCache = new Map<string, string>() // name → id

async function upsertUniversity(name: string): Promise<string> {
  if (uniCache.has(name)) return uniCache.get(name)!

  const existing = await prisma.university.findFirst({ where: { name } })
  if (existing) {
    uniCache.set(name, existing.id)
    return existing.id
  }

  let slug = makeUniversitySlug(name)
  const conflict = await prisma.university.findFirst({ where: { slug } })
  if (conflict) slug = slug + "-" + Date.now().toString(36)

  const created = await prisma.university.create({
    data: {
      slug,
      name,
      shortName: name,
      location:  "ไม่ระบุ",
      color:     "#16a34a",
    },
  })
  uniCache.set(name, created.id)
  return created.id
}

// ── In-memory lookup indexes (pre-loaded at startup) ─────────────────────────
//
// Path A  exact:  `${universityId}:${programCode}:${normMajor}` → facultyId
//   Exact-code match. Safe for regular universities where the programCode is
//   stable across all 5 TCAS years.
//
// Path A  cotmes: `${universityId}:fac:${facultyName}:${normMajor}` → facultyId
//   Faculty-name match for consortium universities (กลุ่มสถาบันแพทยศาสตร์).
//   COTMES assigns a NEW programCode to EACH member university EVERY year, so
//   exact-code matching cannot merge cross-year rows.  Faculty name at COTMES
//   always includes the actual university (e.g. "คณะทันตแพทยศาสตร์ จุฬาลงกรณ์")
//   making it a reliable stable identity within the consortium.
//
//   NOTE: Suffix matching was removed — COTMES reuses the same code suffix for
//   all member universities (e.g. "120101A" = ทันตแพทย์), causing false merges.
//
// Path A.5 loose: `${universityId}:loose:${looseFacultyKey}` → facultyId
//   Semantic-key fallback that absorbs wording drift between TCAS years
//   ("แพทยศาสตรบัณฑิต" vs "หลักสูตรแพทยศาสตรบัณฑิต มหาวิทยาลัยX",
//   majorName="" vs "ภาษาไทย"). Tried after Path A misses, before Path B
//   creates a fresh row. Mirrors the display dedup in queries.ts so a new
//   import can never re-introduce a duplicate the display layer would merge.
//
// Path B  slug:   `${universityId}:slug:${slug}` → facultyId
const facCache = new Map<string, string>()

async function preloadFacultyIndex(): Promise<void> {
  // Pass 1 — programCode + facultyName keys (via TcasScore relation, only rows with code)
  const scores = await prisma.tcasScore.findMany({
    where: { programCode: { not: null } },
    select: {
      programCode: true,
      faculty: {
        select: { id: true, universityId: true, name: true, majorName: true, slug: true,
                  university: { select: { name: true } } },
      },
    },
  })
  for (const s of scores) {
    if (!s.programCode) continue
    const normMajor = normalizeMajor(s.faculty.majorName)
    const uniId     = s.faculty.universityId
    const fId       = s.faculty.id
    const cotmes    = isCOTMES(s.faculty.university.name)

    if (cotmes) {
      // COTMES: facultyName-only key (programCode reassigned each year — never use for lookup)
      facCache.set(`${uniId}:fac:${s.faculty.name}:${normMajor}`, fId)
    } else {
      // Regular uni: exact-code key (stable across years)
      facCache.set(`${uniId}:${s.programCode}:${normMajor}`, fId)
    }
    // Slug key for both
    facCache.set(`${uniId}:slug:${s.faculty.slug}`, fId)
  }

  // Pass 2 — loose-key index for ALL faculties (covers rows that lost programCode
  // or never had a TcasScore yet). Mirrors display dedup in queries.ts.
  const faculties = await prisma.faculty.findMany({
    select: {
      id: true, universityId: true, name: true, program: true, majorName: true, detail: true,
      university: { select: { name: true } },
    },
  })
  for (const f of faculties) {
    const lkey = looseFacultyKey(
      { name: f.name, program: f.program, majorName: f.majorName, detail: f.detail },
      f.university.name,
    )
    // First-write wins: if multiple existing rows share the same loose key (legacy
    // dup), keep the first — Plan A display dedup chooses the one with most scores
    // anyway, and a new import will only add to one of them going forward.
    const k = `${f.universityId}:loose:${lkey}`
    if (!facCache.has(k)) facCache.set(k, f.id)
  }

  console.log(`📋 Pre-loaded ${facCache.size} Faculty cache entries\n`)
}

interface CacheLookup {
  facultyId:   string
  needsUpdate: boolean  // false = exact match, no DB write needed for Faculty
}

/** Resolve facultyId from cache.
 *
 *  Regular universities  → exact programCode + major (stable codes, no update needed on hit)
 *  COTMES consortium     → facultyName + major only  (codes reassigned annually; never use
 *                          programCode for lookup — same code maps to different unis each year)
 *
 *  needsUpdate=false → exact hit, Faculty already has correct data, skip DB write.
 *  needsUpdate=true  → found via fallback (major changed, or COTMES code rotated). */
function lookupCache(
  universityId:   string,
  programCode:    string,
  facultyName:    string,
  normMajor:      string,
  universityName: string,
): CacheLookup | undefined {
  if (isCOTMES(universityName)) {
    // COTMES: facultyName-only lookup (skip programCode entirely)
    const hit1 = facCache.get(`${universityId}:fac:${facultyName}:${normMajor}`)
    if (hit1) return { facultyId: hit1, needsUpdate: false }

    if (normMajor) {
      const hit2 = facCache.get(`${universityId}:fac:${facultyName}:`)
      if (hit2) return { facultyId: hit2, needsUpdate: true }  // null→"ภาษาไทย"
    }
  } else {
    // Regular uni: exact programCode match
    const hit1 = facCache.get(`${universityId}:${programCode}:${normMajor}`)
    if (hit1) return { facultyId: hit1, needsUpdate: false }

    if (normMajor) {
      const hit2 = facCache.get(`${universityId}:${programCode}:`)
      if (hit2) return { facultyId: hit2, needsUpdate: true }  // null→"ภาษาไทย"
    }
  }

  return undefined
}

async function upsertFaculty(row: NormalizedRow, universityId: string): Promise<string> {
  const field      = detectField(row.facultyName, row.programName) as never
  const normMajor  = normalizeMajor(row.majorName)
  const canonicalData = {
    name:      row.facultyName || row.programName,
    program:   row.programName,
    majorName: row.majorName || null,
    detail:    row.detail    || null,
    field,
  }

  // ── Path A: in-memory lookup ──────────────────────────────────────────────────
  if (row.programCode) {
    const result = lookupCache(universityId, row.programCode, row.facultyName, normMajor, row.universityName)
    if (result) {
      const { facultyId, needsUpdate } = result
      if (needsUpdate) {
        await prisma.faculty.update({
          where: { id: facultyId },
          data: { ...canonicalData, programCode: row.programCode },
        })
      }
      // Populate cache for fast subsequent hits
      if (isCOTMES(row.universityName)) {
        facCache.set(`${universityId}:fac:${row.facultyName}:${normMajor}`, facultyId)
      } else {
        facCache.set(`${universityId}:${row.programCode}:${normMajor}`, facultyId)
      }
      return facultyId
    }
  }

  // ── Path A.5: loose-key fallback ─────────────────────────────────────────────
  // Catches wording drift across TCAS years that Path A misses:
  //   • "หลักสูตร" prefix gained/lost
  //   • embedded university suffix added (TCAS69 COTMES pattern)
  //   • majorName flipped between null and "ภาษาไทย"
  //   • degree-type parens like "(ศศ.บ.)"
  // Same key shape as queries.ts/deduplicateFacultyRows.
  const looseKey = looseFacultyKey(
    { name: row.facultyName, program: row.programName, majorName: row.majorName || null, detail: row.detail || null },
    row.universityName,
  )
  const looseCacheKey = `${universityId}:loose:${looseKey}`
  const looseHit      = facCache.get(looseCacheKey)
  if (looseHit) {
    // Update existing row with the latest canonical data + programCode so
    // subsequent rows in the same run hit Path A first.
    await prisma.faculty.update({
      where: { id: looseHit },
      data:  { ...canonicalData, programCode: row.programCode || null },
    })
    if (row.programCode) {
      if (isCOTMES(row.universityName)) {
        facCache.set(`${universityId}:fac:${row.facultyName}:${normMajor}`, looseHit)
      } else {
        facCache.set(`${universityId}:${row.programCode}:${normMajor}`, looseHit)
      }
    }
    return looseHit
  }

  // ── Path B: slug-based upsert (first insert) ─────────────────────────────────
  const slug      = makeFacultySlug(row.universityName, row.facultyName, row.programName, row.majorName, row.detail)
  const cacheKeyB = `${universityId}:slug:${slug}`
  if (facCache.has(cacheKeyB)) return facCache.get(cacheKeyB)!

  const faculty = await prisma.faculty.upsert({
    where:  { universityId_slug: { universityId, slug } },
    update: { ...canonicalData, programCode: row.programCode || null },
    create: {
      universityId,
      slug,
      programCode: row.programCode || null,
      ...canonicalData,
    },
  })

  // Populate cache for this new Faculty
  facCache.set(cacheKeyB, faculty.id)
  facCache.set(looseCacheKey, faculty.id)
  if (row.programCode) {
    if (isCOTMES(row.universityName)) {
      facCache.set(`${universityId}:fac:${row.facultyName}:${normMajor}`, faculty.id)
    } else {
      facCache.set(`${universityId}:${row.programCode}:${normMajor}`, faculty.id)
    }
  }
  return faculty.id
}

async function upsertScore(row: NormalizedRow, facultyId: string): Promise<void> {
  await prisma.tcasScore.upsert({
    where:  { facultyId_year_round: { facultyId, year: row.year, round: 3 } },
    update: {
      programCode: row.programCode || null,
      minScore:    row.minScore,
      avgScore:    row.avgScore,
      maxScore:    row.maxScore,
      seats:       row.seats > 0 ? row.seats : null,
    },
    create: {
      facultyId,
      year:        row.year,
      round:       3,
      programCode: row.programCode || null,
      minScore:    row.minScore,
      avgScore:    row.avgScore,
      maxScore:    row.maxScore,
      seats:       row.seats > 0 ? row.seats : null,
    },
  })
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🚀 TCAS Import (v2) — เริ่มต้น\n")

  // Pre-load existing universities
  const existingUnis = await prisma.university.findMany()
  for (const u of existingUnis) uniCache.set(u.name, u.id)
  console.log(`📚 Pre-loaded ${existingUnis.length} universities`)

  // Pre-load Faculty index (programCode + slug → facultyId) into memory
  // so upsertFaculty never needs to query DB per row.
  await preloadFacultyIndex()

  const grandTotal = { rows: 0, universities: new Set<string>(), faculties: 0, scores: 0 }

  for (const file of FILES) {
    console.log(`📂 Processing TCAS${file.year - 2500}...`)
    const raw        = readCsv(file.path)
    const normalized = file.normalize(raw)
    const cleaned    = clean(normalized, file.year)

    let fileScores = 0
    for (const row of cleaned) {
      grandTotal.universities.add(row.universityName)
      const universityId = await upsertUniversity(row.universityName)
      const facultyId    = await upsertFaculty(row, universityId)
      await upsertScore(row, facultyId)
      fileScores++
    }

    console.log(`  ✅ Imported ${fileScores} scores\n`)
    grandTotal.rows   += cleaned.length
    grandTotal.scores += fileScores
  }

  grandTotal.faculties = facCache.size

  console.log("═══════════════════════════════════")
  console.log("✅ Import เสร็จสมบูรณ์!")
  console.log(`   มหาวิทยาลัย    : ${grandTotal.universities.size}`)
  console.log(`   หลักสูตร/สาขา  : ${grandTotal.faculties}`)
  console.log(`   คะแนนที่นำเข้า : ${grandTotal.scores} records (5 ปี)`)
  console.log("═══════════════════════════════════")
}

main()
  .catch(e => { console.error("❌ Import failed:", e); process.exit(1) })
  .finally(() => prisma.$disconnect())
