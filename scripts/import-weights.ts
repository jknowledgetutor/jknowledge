/**
 * Import subject weights (FacultyRequirement) from mytcas — track-aware.
 *
 *   npx tsx --env-file=.env.local scripts/import-weights.ts            dry run (READ ONLY)
 *   npx tsx --env-file=.env.local scripts/import-weights.ts --commit   write in one transaction
 *
 * Source: rounds/[programCode].json — one entry per admission project. Round-3
 * entries ("3_YYYY", latest year auto-detected) carry the weights in `scores`.
 *
 * Rules:
 *  - Weights only. Never writes TcasScore — historical scores come from the ทปอ CSVs (D4).
 *  - A program can have several round-3 projects ("รอบที่ 3 Admission รูปแบบที่ 1/2")
 *    with different weights. Each Faculty track is matched to its project with
 *    trackKey(Faculty.detail) === trackKey(project_name_th). Ambiguous → left unchanged.
 *  - Weights using keys the calculator can't score (priority_score, ged_score, university-only tests)
 *    are skipped, so the analyze form never computes a wrong total.
 *  - estMinScore is kept as is (its source, ly-programs, now returns 403).
 */

import { createRequire } from "module"
import { randomUUID } from "crypto"
import { mkdirSync, writeFileSync } from "fs"
import { trackKey } from "../src/lib/normalize-faculty"
import { SUBJECT_LABELS } from "../src/lib/subjects"

const { Client } = createRequire(import.meta.url)("pg")
const COMMIT = process.argv.includes("--commit")

const BASE_URL   = "https://my-tcas.s3.ap-southeast-1.amazonaws.com/mytcas"
const BATCH_SIZE = 20
const DELAY_MS   = 200
const FETCH_HEADERS = { Referer: "https://course.mytcas.com/" }

/** Keys the analyze calculator can score (src/lib/subjects.ts — grades scale by 4). */
const SCORABLE = new Set(Object.keys(SUBJECT_LABELS))
const META_KEYS = new Set(["cal_type", "cal_score_sum", "cal_subject_name"])

interface RoundEntry {
  type: string
  project_name_th?: string
  scores?: Record<string, number | string>
}
type Weights = Record<string, number | string>
type Pg = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>; end: () => Promise<void> }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function fetchRound3(code: string): Promise<{ year: number; entries: RoundEntry[] } | null> {
  try {
    const res = await fetch(`${BASE_URL}/rounds/${code}.json`, { headers: FETCH_HEADERS })
    if (!res.ok) return null
    const data = (await res.json()) as RoundEntry[]
    if (!Array.isArray(data)) return null
    const r3 = data.filter((r) => /^3_\d{4}$/.test(r.type) && r.scores && Object.keys(r.scores).length > 0)
    if (r3.length === 0) return null
    const year = Math.max(...r3.map((r) => Number(r.type.slice(2))))
    return { year, entries: r3.filter((r) => r.type === `3_${year}`) }
  } catch {
    return null
  }
}

/** Every weight key must be something the analyze calculator can score. */
function unscorableKeys(w: Weights): string[] {
  const bestOf = typeof w.cal_subject_name === "string" ? w.cal_subject_name.split(/[|\s]+/).filter(Boolean) : []
  return Object.keys(w).filter((k) => !META_KEYS.has(k) && !SCORABLE.has(k))
    .concat(bestOf.filter((k) => !SCORABLE.has(k)))
}

const sameWeights = (a: Weights, b: Weights) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

/** Pick the round-3 project for one Faculty track, or explain why not. */
function pickEntry(entries: RoundEntry[], facultyTrack: string, tracksOnCode: number):
  { entry: RoundEntry } | { skip: "ambiguous" | "no-match" } {
  if (entries.length === 1 && tracksOnCode === 1) return { entry: entries[0] }
  const byKey = entries.filter((e) => trackKey(e.project_name_th) === facultyTrack)
  if (byKey.length === 1) return { entry: byKey[0] }
  // All projects share the same weights → the track doesn't matter.
  if (entries.every((e) => sameWeights(e.scores!, entries[0].scores!))) return { entry: entries[0] }
  return { skip: byKey.length > 1 ? "ambiguous" : "no-match" }
}

async function main() {
  const c: Pg = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await (c as unknown as { connect: () => Promise<void> }).connect()
  await c.query(COMMIT ? "BEGIN" : "BEGIN READ ONLY")
  try {
    await run(c)
    await c.query(COMMIT ? "COMMIT" : "ROLLBACK")
    console.log(COMMIT ? "✅ COMMITTED" : "↩️  DRY RUN — nothing written")
  } catch (e) {
    await c.query("ROLLBACK")
    throw e
  } finally {
    await c.end()
  }
}

async function run(c: Pg) {
  // Latest program code per faculty + its track + current requirement.
  const faculties = (await c.query(`
    SELECT f.id, f.detail, u."shortName" uni, f.program,
      (SELECT s."programCode" FROM "TcasScore" s WHERE s."facultyId" = f.id AND s."programCode" IS NOT NULL ORDER BY s.year DESC LIMIT 1) code,
      r.weights cur_weights, r.year cur_year
    FROM "Faculty" f JOIN "University" u ON u.id = f."universityId"
    LEFT JOIN "FacultyRequirement" r ON r."facultyId" = f.id`)).rows as
    { id: string; detail: string | null; uni: string; program: string; code: string | null; cur_weights: Weights | null; cur_year: number | null }[]

  const byCode = new Map<string, typeof faculties>()
  for (const f of faculties) if (f.code) (byCode.get(f.code) ?? byCode.set(f.code, []).get(f.code)!).push(f)
  const codes = [...byCode.keys()]
  console.log(`Faculties: ${faculties.length} · with a program code: ${faculties.filter((f) => f.code).length} · unique codes: ${codes.length}`)

  const fetched = new Map<string, Awaited<ReturnType<typeof fetchRound3>>>()
  for (let i = 0; i < codes.length; i += BATCH_SIZE) {
    const batch = codes.slice(i, i + BATCH_SIZE)
    const res = await Promise.all(batch.map(fetchRound3))
    batch.forEach((code, j) => fetched.set(code, res[j]))
    process.stdout.write(`\r  fetched ${Math.min(i + BATCH_SIZE, codes.length)}/${codes.length}`)
    await sleep(DELAY_MS)
  }
  console.log("")

  const stats = { notOnMytcas: 0, ambiguous: 0, noMatch: 0, unscorable: 0, unchanged: 0, update: 0, create: 0 }
  const years = new Map<number, number>()
  const unscorableKeyCount = new Map<string, number>()
  const writes: { facultyId: string; year: number; weights: Weights }[] = []
  const examples: string[] = []

  for (const [code, list] of byCode) {
    const r3 = fetched.get(code)
    if (!r3) { stats.notOnMytcas += list.length; continue }
    for (const f of list) {
      const pick = pickEntry(r3.entries, trackKey(f.detail), list.length)
      if ("skip" in pick) { pick.skip === "ambiguous" ? stats.ambiguous++ : stats.noMatch++; continue }
      const w = pick.entry.scores as Weights
      const bad = unscorableKeys(w)
      if (bad.length) { stats.unscorable++; bad.forEach((k) => unscorableKeyCount.set(k, (unscorableKeyCount.get(k) ?? 0) + 1)); continue }
      if (f.cur_weights && f.cur_year === r3.year && sameWeights(f.cur_weights, w)) { stats.unchanged++; continue }
      f.cur_weights ? stats.update++ : stats.create++
      years.set(r3.year, (years.get(r3.year) ?? 0) + 1)
      writes.push({ facultyId: f.id, year: r3.year, weights: w })
      if (list.length > 1 && examples.length < 8) examples.push(`${f.uni} · ${f.program} [${f.detail ?? ""}] ← "${pick.entry.project_name_th}" ${JSON.stringify(w)}`)
    }
  }

  console.log(`\nNot on mytcas (no round-3 data): ${stats.notOnMytcas}`)
  console.log(`Skipped — ambiguous track: ${stats.ambiguous} · no matching project: ${stats.noMatch} · unscorable keys: ${stats.unscorable}`)
  console.log(`  unscorable keys: ${JSON.stringify(Object.fromEntries([...unscorableKeyCount].sort((a, b) => b[1] - a[1])))}`)
  console.log(`Unchanged: ${stats.unchanged} · update: ${stats.update} · create: ${stats.create} · weight years: ${JSON.stringify(Object.fromEntries(years))}`)
  console.log("Track-matched examples:"); examples.forEach((e) => console.log("  " + e.slice(0, 260)))

  if (!COMMIT || writes.length === 0) return
  mkdirSync("backups", { recursive: true })
  const backup = `backups/weights-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
  writeFileSync(backup, JSON.stringify((await c.query(`SELECT * FROM "FacultyRequirement"`)).rows))
  console.log(`Backup → ${backup}`)
  await c.query(`INSERT INTO "FacultyRequirement" (id, "facultyId", year, weights, "updatedAt")
    SELECT id, f, y, w::jsonb, now() FROM unnest($1::text[], $2::text[], $3::int[], $4::text[]) AS x(id, f, y, w)
    ON CONFLICT ("facultyId") DO UPDATE SET year = EXCLUDED.year, weights = EXCLUDED.weights, "updatedAt" = now()`,
    [writes.map(() => "c" + randomUUID().replace(/-/g, "").slice(0, 24)), writes.map((w) => w.facultyId), writes.map((w) => w.year), writes.map((w) => JSON.stringify(w.weights))])
  console.log(`Wrote ${writes.length} FacultyRequirement rows`)
}

main().catch((e) => { console.error(e); process.exit(1) })
