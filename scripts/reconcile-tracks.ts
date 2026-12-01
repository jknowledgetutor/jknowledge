/**
 * D2 + D10 — reconcile TcasScore/Faculty against the ทปอ CSVs.
 *
 *   npx tsx --env-file=.env.local scripts/reconcile-tracks.ts [--out plan.json]   dry run (READ ONLY)
 *   ... --rehearse   apply inside one transaction, verify, then ROLLBACK (nothing persists)
 *   ... --commit     same, then COMMIT. Writes backups/reconcile-<ts>.json first.
 *
 * Plan, apply and verification all run inside ONE transaction on ONE connection,
 * so the plan is computed from exactly the data it writes over.
 *
 * What it plans:
 *  - D2  split admission tracks: a program with several tracks in one year
 *        ("รูปแบบที่ 1/2") gets one Faculty per track (trackKey of `detail`), so
 *        later years no longer overwrite earlier tracks.
 *  - D10 merge split rows: Faculty rows that are the same program (same code+major,
 *        or same COTMES faculty name once whitespace is normalised) collapse into one.
 *  - Faculty ids are preserved: each program's existing row keeps its default track,
 *    so current URLs keep working. Only extra tracks get new rows.
 */

import { createRequire } from "module"
import { mkdirSync, writeFileSync } from "fs"
import { randomUUID } from "crypto"
import { FILES, clean, detectField, isCOTMES, makeFacultySlug, readCsv, type NormalizedRow } from "./lib/tcas-source"
import { looseFacultyKey, looseMajor, trackKey } from "../src/lib/normalize-faculty"

const { Client } = createRequire(import.meta.url)("pg")

type DbFaculty = { id: string; universityId: string; uni: string; slug: string; name: string; program: string; majorName: string | null; detail: string | null; campus: string | null }
type DbScore = { facultyId: string; year: number; programCode: string | null; minScore: number; maxScore: number | null; seats: number | null }
type Row = NormalizedRow & { universityId: string; lineage: string; track: string }

const outArg = process.argv.indexOf("--out")
const OUT = outArg > -1 ? process.argv[outArg + 1] : null
const COMMIT = process.argv.includes("--commit")
const APPLY = COMMIT || process.argv.includes("--rehearse")
type Pg = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>; end: () => Promise<void> }

const normName = (s: string) => s.replace(/\s+/g, " ").trim()

async function loadDb(c: Pg) {
  const q = async <T,>(sql: string) => (await c.query(sql)).rows as T[]
  const unis = await q<{ id: string; name: string }>(`SELECT id, name FROM "University"`)
  const hasCampus = (await q<{ n: number }>(`SELECT count(*)::int n FROM information_schema.columns WHERE table_name = 'Faculty' AND column_name = 'campus'`))[0].n > 0
  const faculties = await q<DbFaculty>(`SELECT f.id, f."universityId", u.name uni, f.slug, f.name, f.program, f."majorName", f.detail,
    ${hasCampus ? "f.campus" : "NULL::text AS campus"} FROM "Faculty" f JOIN "University" u ON u.id = f."universityId"`)
  const scores = await q<DbScore>(`SELECT "facultyId", year, "programCode", "minScore", "maxScore", seats FROM "TcasScore"`)
  const refs = await q<{ facultyId: string; predictions: number; mbti: number; requirement: number }>(`
    SELECT f.id "facultyId",
      (SELECT count(*)::int FROM "PredictionHistory" p WHERE p."facultyId" = f.id) predictions,
      (SELECT count(*)::int FROM "FacultyMBTIMatch" m WHERE m."facultyId" = f.id) mbti,
      (SELECT count(*)::int FROM "FacultyRequirement" r WHERE r."facultyId" = f.id) requirement
    FROM "Faculty" f`)
  return { unis, faculties, scores, refs }
}

async function main() {
  const c: Pg = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await (c as unknown as { connect: () => Promise<void> }).connect()
  await c.query(APPLY ? "BEGIN" : "BEGIN READ ONLY")
  try {
    await run(c)
    if (APPLY) {
      // Idempotency proof: planning again on the data just written must be a no-op.
      const silent = console.log; console.log = () => {}
      const again = await run(c, false).finally(() => { console.log = silent })
      console.log("Second pass:", JSON.stringify(again))
      if (Object.values(again).some((n) => n !== 0)) throw new Error("Second pass is not a no-op — rolling back")
    }
    await c.query(COMMIT ? "COMMIT" : "ROLLBACK")
    console.log(COMMIT ? "✅ COMMITTED" : "↩️  ROLLED BACK — nothing persisted")
  } catch (e) {
    await c.query("ROLLBACK")
    throw e
  } finally {
    await c.end()
  }
}

type PlanSummary = { newRows: number; merged: number; changed: number; added: number; removed: number; campus: number; relabel: number }

async function run(c: Pg, apply = APPLY): Promise<PlanSummary> {
  const db = await loadDb(c)
  const uniIdByName = new Map(db.unis.map((u) => [u.name, u.id]))
  const facById = new Map(db.faculties.map((f) => [f.id, f]))
  const scoresByFac = new Map<string, DbScore[]>()
  for (const s of db.scores) (scoresByFac.get(s.facultyId) ?? scoresByFac.set(s.facultyId, []).get(s.facultyId)!).push(s)
  const nScores = (id: string) => scoresByFac.get(id)?.length ?? 0

  // ── Lineage index: which existing Faculty does a CSV row belong to? ──────────
  // Several existing rows may share a key (the D10 splits) → canonical = most scores.
  const lineageIdx = new Map<string, Set<string>>()
  const add = (k: string, id: string) => (lineageIdx.get(k) ?? lineageIdx.set(k, new Set()).get(k)!).add(id)
  for (const s of db.scores) {
    const f = facById.get(s.facultyId)!
    if (isCOTMES(f.uni)) continue
    if (s.programCode) add(`${f.universityId}|code:${s.programCode}|${looseMajor(f.majorName)}`, f.id)
  }
  for (const f of db.faculties) {
    if (isCOTMES(f.uni)) add(`${f.universityId}|fac:${normName(f.name)}|${looseMajor(f.majorName)}`, f.id)
    add(`${f.universityId}|loose:${looseFacultyKey(f, f.uni)}`, f.id)
  }
  const canonical = (ids: Set<string>) => [...ids].sort((a, b) => nScores(b) - nScores(a) || a.localeCompare(b))[0]
  // All existing rows of a lineage — after a previous run these are its track rows.
  const members = new Map<string, Set<string>>()
  const lineageOf = (r: NormalizedRow, universityId: string): string => {
    const major = looseMajor(r.majorName)
    const keys = isCOTMES(r.universityName)
      ? [`${universityId}|fac:${normName(r.facultyName)}|${major}`]
      : [`${universityId}|code:${r.programCode}|${major}`, `${universityId}|code:${r.programCode}|`]
    keys.push(`${universityId}|loose:${looseFacultyKey(
      { name: r.facultyName, program: r.programName, majorName: r.majorName || null, detail: r.detail || null }, r.universityName)}`)
    for (const k of keys) {
      const ids = lineageIdx.get(k)
      if (!ids) continue
      const canon = canonical(ids)
      const m = members.get(canon) ?? members.set(canon, new Set([canon])).get(canon)!
      ids.forEach((id) => m.add(id))
      return canon
    }
    return `new:${keys[0]}`
  }

  // ── Build target rows from the CSVs ──────────────────────────────────────────
  const rows: Row[] = []
  const newUnis = new Set<string>()
  for (const file of FILES) {
    for (const r of clean(file.normalize(readCsv(file.path)), file.year)) {
      const universityId = uniIdByName.get(r.universityName)
      if (!universityId) { newUnis.add(r.universityName); continue }
      rows.push({ ...r, universityId, lineage: lineageOf(r, universityId), track: "" })
    }
  }

  // Track is decided per lineage across all years, so a track lines up year to year:
  //  - codeSplit:   some year lists 2+ program codes (old import merged distinct
  //                 programs like …2003B / …2003Q) → split by code in every year
  //  - detailSplit: some year lists 2+ rows under one code ("รูปแบบที่ 1/2")
  //                 → split by trackKey(detail) in every year
  const byLineageYear = new Map<string, Row[]>()
  for (const r of rows) { const k = `${r.lineage}|${r.year}`; (byLineageYear.get(k) ?? byLineageYear.set(k, []).get(k)!).push(r) }
  const codeSplit = new Set<string>(), detailSplit = new Set<string>()
  for (const grp of byLineageYear.values()) {
    if (grp.length < 2) continue
    const codes = grp.map((r) => r.programCode)
    if (new Set(codes).size > 1) codeSplit.add(grp[0].lineage)
    if (new Set(codes).size < codes.length) detailSplit.add(grp[0].lineage)
  }
  for (const r of rows) {
    const byCode = codeSplit.has(r.lineage) && !isCOTMES(r.universityName)
    r.track = [byCode ? r.programCode : "", detailSplit.has(r.lineage) ? trackKey(r.detail) : ""].filter(Boolean).join("|")
  }
  const collisions: { lineage: string; year: number; track: string; kept: Row; dropped: Row[] }[] = []
  const finalRows: Row[] = []
  for (const grp of byLineageYear.values()) {
    const byTrack = new Map<string, Row[]>()
    for (const r of grp) (byTrack.get(r.track) ?? byTrack.set(r.track, []).get(r.track)!).push(r)
    for (const [track, rs] of byTrack) {
      // ponytail: identical track label twice in one year → keep the row with most seats; rare (see report)
      const kept = rs.reduce((a, b) => (b.seats > a.seats ? b : a))
      finalRows.push(kept)
      if (rs.length > 1) collisions.push({ lineage: grp[0].lineage, year: grp[0].year, track, kept, dropped: rs.filter((r) => r !== kept) })
    }
  }

  // ── Target faculties = (lineage, track); assign ids ──────────────────────────
  const targets = new Map<string, { lineage: string; track: string; rows: Row[]; id?: string }>()
  for (const r of finalRows) {
    const k = `${r.lineage}#${r.track}`
    ;(targets.get(k) ?? targets.set(k, { lineage: r.lineage, track: r.track, rows: [] }).get(k)!).rows.push(r)
  }
  const byLineage = new Map<string, (typeof targets extends Map<string, infer V> ? V : never)[]>()
  for (const t of targets.values()) (byLineage.get(t.lineage) ?? byLineage.set(t.lineage, []).get(t.lineage)!).push(t)
  // Idempotency: a previous run already created one row per track. Re-use the
  // existing row whose own track signature (latest code / trackKey of its detail)
  // equals the planned track, so a second run plans no changes.
  const latestCode = (id: string) =>
    (scoresByFac.get(id) ?? []).reduce<DbScore | null>((a, b) => (!a || b.year > a.year ? b : a), null)?.programCode ?? ""
  const sigOf = (id: string, lineage: string) => {
    const f = facById.get(id)!
    const byCode = codeSplit.has(lineage) && !isCOTMES(f.uni)
    return [byCode ? latestCode(id) : "", detailSplit.has(lineage) ? trackKey(f.detail) : ""].filter(Boolean).join("|")
  }
  const taken = new Set<string>() // global: one existing row can serve only one target
  for (const [lineage, ts] of byLineage) {
    if (lineage.startsWith("new:")) continue
    const pool = [...(members.get(lineage) ?? new Set([lineage]))].sort((a, b) => nScores(b) - nScores(a) || a.localeCompare(b))
    const overlap = (id: string, t: { rows: Row[] }) => {
      const ys = new Set((scoresByFac.get(id) ?? []).map((s) => s.year))
      return t.rows.filter((r) => ys.has(r.year)).length
    }
    const best = (cands: string[], t: { rows: Row[] }) =>
      cands.sort((a, b) => overlap(b, t) - overlap(a, t) || nScores(b) - nScores(a))[0]
    // 1) same track signature (ties → most overlapping years)
    for (const t of ts) {
      const hit = best(pool.filter((id) => !taken.has(id) && sigOf(id, lineage) === t.track), t)
      if (hit) { t.id = hit; taken.add(hit) }
    }
    // 2) a leftover existing row that already holds some of these years
    //    (e.g. the default-track row whose old detail looks like another track)
    for (const t of [...ts].sort((a, b) => b.rows.length - a.rows.length)) {
      if (t.id) continue
      const hit = best(pool.filter((id) => !taken.has(id) && overlap(id, t) > 0), t)
      if (hit) { t.id = hit; taken.add(hit) }
    }
    // First run (no track rows yet): the lineage's row keeps the default track,
    // else the track with the most years.
    if (!taken.has(lineage)) {
      const free = ts.filter((t) => !t.id)
      const keeper = free.find((t) => t.track === "") ?? [...free].sort((a, b) => b.rows.length - a.rows.length)[0]
      if (keeper) keeper.id = lineage
    }
  }

  // ── Diff ─────────────────────────────────────────────────────────────────────
  const usedIds = new Set([...targets.values()].map((t) => t.id).filter(Boolean) as string[])
  const csvLineages = new Set(rows.map((r) => r.lineage))
  // Duplicate rows of one program fold into that program's canonical row.
  const mergeInto = new Map<string, string>()
  for (const ids of lineageIdx.values()) {
    if (ids.size < 2) continue
    const canon = canonical(ids)
    for (const id of ids) if (id !== canon && !mergeInto.has(id)) mergeInto.set(id, canon)
  }
  const resolveMerge = (id: string): string | undefined => {
    const seen = new Set<string>()
    let cur = mergeInto.get(id)
    while (cur && !usedIds.has(cur) && !seen.has(cur)) { seen.add(cur); cur = mergeInto.get(cur) }
    return cur && usedIds.has(cur) ? cur : undefined
  }
  const mergedAway = db.faculties.filter((f) => !usedIds.has(f.id) && !csvLineages.has(f.id) && resolveMerge(f.id))
  const untouched = db.faculties.filter((f) => !usedIds.has(f.id) && !mergedAway.includes(f))
  const refsById = new Map(db.refs.map((r) => [r.facultyId, r]))

  let same = 0, changed = 0, added = 0
  const changedEx: string[] = []
  for (const t of targets.values()) {
    if (!t.id) { added += t.rows.length; continue }
    const existing = new Map((scoresByFac.get(t.id) ?? []).map((s) => [s.year, s]))
    for (const r of t.rows) {
      const e = existing.get(r.year)
      if (!e) added++
      else if (Math.abs(e.minScore - r.minScore) < 1e-6 && Math.abs((e.maxScore ?? 0) - r.maxScore) < 1e-6) same++
      else { changed++; if (changedEx.length < 12) changedEx.push(`${facById.get(t.id)!.uni} · ${facById.get(t.id)!.program} ${r.year}: ${e.minScore} → ${r.minScore} (track "${t.track}")`) }
    }
  }
  const finalCount = new Map<string, number>()
  for (const t of targets.values()) if (t.id) finalCount.set(t.id, t.rows.length)
  let removed = 0
  for (const f of db.faculties) if (usedIds.has(f.id)) removed += Math.max(0, nScores(f.id) - (finalCount.get(f.id) ?? 0))

  const newTargets = [...targets.values()].filter((t) => !t.id)
  const latestRow = (t: { rows: Row[] }) => t.rows.reduce((a, b) => (b.year > a.year ? b : a))
  const campusUpdates = [...targets.values()].filter((t) => t.id && (facById.get(t.id)?.campus ?? "") !== latestRow(t).campus)
  const relabelPlan = [...targets.values()].filter((t) => t.id && (t.track || detailSplit.has(t.lineage))
    && (facById.get(t.id)?.detail ?? null) !== (latestRow(t).detail || null)).length
  const summary: PlanSummary = { newRows: newTargets.length, merged: mergedAway.length, changed, added, removed, campus: campusUpdates.length, relabel: relabelPlan }
  const splitLineages = [...byLineage.entries()].filter(([, ts]) => ts.length > 1)
  const refTotals = (fs: DbFaculty[]) => fs.reduce((a, f) => {
    const r = refsById.get(f.id); return { predictions: a.predictions + (r?.predictions ?? 0), mbti: a.mbti + (r?.mbti ?? 0), requirement: a.requirement + (r?.requirement ?? 0) }
  }, { predictions: 0, mbti: 0, requirement: 0 })

  const label = (t: { rows: Row[]; track: string; id?: string }) => {
    const r = t.rows[0]
    return `${r.universityName} · ${r.facultyName} · ${r.programName}${r.majorName ? " · " + r.majorName : ""} [track "${t.track}" ${t.id ? "keep " + t.id : "NEW"}] ${t.rows.map((x) => `${x.year}:${x.minScore}`).sort().join(" ")}`
  }

  console.log("\n════════ DRY RUN — nothing written ════════")
  console.log(`CSV rows after clean           : ${rows.length}  (unknown universities skipped: ${newUnis.size}${newUnis.size ? " → " + [...newUnis].join(", ") : ""})`)
  console.log(`Same-track duplicates in a year: ${collisions.length} (kept the row with most seats)`)
  console.log(`Target faculties               : ${targets.size}  (existing ids kept: ${usedIds.size}, NEW rows: ${newTargets.length})`)
  console.log(`  programs split into tracks   : ${splitLineages.length}`)
  console.log(`  new-lineage (not in DB)      : ${newTargets.filter((t) => t.lineage.startsWith("new:")).length}`)
  console.log(`Existing faculties merged away : ${mergedAway.length}  refs → ${JSON.stringify(refTotals(mergedAway))}`)
  console.log(`Existing faculties not in CSV  : ${untouched.length}  (left as is)`)
  console.log(`Scores: same ${same} · changed ${changed} · added ${added} · removed-from-faculty ${removed}`)
  console.log(`Campus to set on existing faculties: ${campusUpdates.length}`)
  if (process.argv.includes("--debug")) {
    const sig = (id: string) => `${id.slice(-6)}:${JSON.stringify(sigOf(id, [...byLineage.keys()].find((l) => members.get(l)?.has(id)) ?? id))}`
    console.log("— DEBUG new targets —")
    newTargets.filter((t) => !t.lineage.startsWith("new:")).slice(0, 8).forEach((t) => console.log(
      `  ${latestRow(t).universityName} · ${latestRow(t).programName} track=${JSON.stringify(t.track)} years=${t.rows.map((r) => r.year)} pool=[${[...(members.get(t.lineage) ?? [])].map(sig).join(" ")}] split=${codeSplit.has(t.lineage) ? "code" : ""}${detailSplit.has(t.lineage) ? "detail" : ""}`))
    console.log("— DEBUG merged away —")
    mergedAway.slice(0, 8).forEach((f) => console.log(`  ${f.uni} · ${f.program} · detail=${JSON.stringify(f.detail)} → into ${resolveMerge(f.id)?.slice(-6)} scores=${(scoresByFac.get(f.id) ?? []).map((s) => s.year + ":" + s.programCode).join(",")}`))
  }
  console.log("\n— Example: มมส. วิทยาการคอมพิวเตอร์ 10210112220201A —")
  for (const t of targets.values()) if (t.rows.some((r) => r.programCode === "10210112220201A")) console.log("  " + label(t))
  console.log("\n— Split examples —")
  splitLineages.slice(0, 6).forEach(([, ts]) => { ts.forEach((t) => console.log("  " + label(t))); console.log("") })
  console.log("— Changed-score examples —"); changedEx.forEach((e) => console.log("  " + e))
  console.log("\n— Same-track duplicate examples —")
  collisions.slice(0, 6).forEach((c) => console.log(`  ${c.kept.universityName} · ${c.kept.programName} ${c.year} track "${c.track}": kept ${c.kept.minScore}/${c.kept.seats} seats, dropped ${c.dropped.map((d) => `${d.minScore}/${d.seats} "${d.detail}"`).join("; ")}`))
  console.log("\n— New-lineage examples (no matching Faculty in DB) —")
  const newLin = newTargets.filter((t) => t.lineage.startsWith("new:"))
  const yearsOfNew = new Map<number, number>()
  for (const t of newLin) for (const r of t.rows) yearsOfNew.set(r.year, (yearsOfNew.get(r.year) ?? 0) + 1)
  console.log("  rows by year:", JSON.stringify(Object.fromEntries([...yearsOfNew].sort())))
  newLin.slice(0, 8).forEach((t) => console.log("  " + label(t) + ` code=${t.rows[0].programCode} detail="${t.rows[0].detail}"`))
  console.log("\n— Merged-away examples —")
  mergedAway.slice(0, 8).forEach((f) => console.log(`  ${f.uni} · ${f.name} · ${f.program} · ${f.majorName ?? "∅"} (${nScores(f.id)} scores)`))

  if (OUT) {
    writeFileSync(OUT, JSON.stringify({
      generatedAt: new Date().toISOString(),
      targets: [...targets.values()].map((t) => ({ id: t.id ?? null, lineage: t.lineage, track: t.track, detail: t.rows[0].detail, rows: t.rows.map(({ year, programCode, minScore, maxScore, seats, facultyName, programName, majorName, universityId }) => ({ year, programCode, minScore, maxScore, seats, facultyName, programName, majorName, universityId })) })),
      mergedAway: mergedAway.map((f) => f.id),
      collisions: collisions.map((c) => ({ year: c.year, track: c.track, kept: c.kept.detail, dropped: c.dropped.map((d) => d.detail) })),
    }, null, 1))
    console.log(`\nPlan written to ${OUT}`)
  }
  if (!apply) return summary

  // ════════ APPLY (inside the caller's transaction) ════════
  console.log(`\n════════ APPLY — ${COMMIT ? "will COMMIT" : "rehearsal, will ROLLBACK"} ════════`)

  // 1. Backup every row this run can touch.
  if (COMMIT) {
    mkdirSync("backups", { recursive: true })
    const file = `backups/reconcile-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
    const dump = async (t: string) => (await c.query(`SELECT * FROM "${t}"`)).rows
    writeFileSync(file, JSON.stringify({
      Faculty: await dump("Faculty"), TcasScore: await dump("TcasScore"),
      FacultyRequirement: await dump("FacultyRequirement"), FacultyMBTIMatch: await dump("FacultyMBTIMatch"),
      PredictionHistory: (await c.query(`SELECT id, "facultyId" FROM "PredictionHistory"`)).rows,
    }))
    console.log(`Backup → ${file}`)
  }

  const newId = () => "c" + randomUUID().replace(/-/g, "").slice(0, 24)
  const latest = (t: { rows: Row[] }) => t.rows.reduce((a, b) => (b.year > a.year ? b : a))

  // 2. Insert one Faculty per new track. Slug must be unique per university.
  const slugs = new Set(db.faculties.map((f) => `${f.universityId}|${f.slug}`))
  await c.query(`ALTER TABLE "Faculty" ADD COLUMN IF NOT EXISTS "campus" TEXT`) // = migration 20261201_faculty_campus
  const ins = { id: [] as string[], uni: [] as string[], slug: [] as string[], code: [] as (string | null)[], name: [] as string[], program: [] as string[], major: [] as (string | null)[], detail: [] as (string | null)[], field: [] as string[], campus: [] as (string | null)[] }
  for (const t of newTargets) {
    const r = latest(t)
    const base = makeFacultySlug(r.universityName, r.facultyName, r.programName, r.majorName, r.detail) + (t.track ? `|track:${t.track}` : "")
    let slug = base
    for (let n = 2; slugs.has(`${r.universityId}|${slug}`); n++) slug = `${base}|n${n}`
    slugs.add(`${r.universityId}|${slug}`)
    t.id = newId()
    ins.id.push(t.id); ins.uni.push(r.universityId); ins.slug.push(slug); ins.code.push(r.programCode || null)
    ins.name.push(r.facultyName || r.programName); ins.program.push(r.programName); ins.major.push(r.majorName || null)
    ins.detail.push(r.detail || null); ins.field.push(detectField(r.facultyName, r.programName)); ins.campus.push(r.campus || null)
  }
  await c.query(`INSERT INTO "Faculty" (id, "universityId", slug, "programCode", name, program, "majorName", detail, field, campus, "updatedAt")
    SELECT id, u, s, pc, n, p, m, d, f::"FacultyField", cp, now()
    FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[]) AS x(id, u, s, pc, n, p, m, d, f, cp)`,
    [ins.id, ins.uni, ins.slug, ins.code, ins.name, ins.program, ins.major, ins.detail, ins.field, ins.campus])
  const cu = await c.query(`UPDATE "Faculty" f SET campus = x.cp, "updatedAt" = now() FROM unnest($1::text[], $2::text[]) AS x(id, cp) WHERE f.id = x.id`,
    [campusUpdates.map((t) => t.id!), campusUpdates.map((t) => latestRow(t).campus || null)])
  console.log(`Campus set on existing Faculty: ${cu.rowCount}`)
  console.log(`Inserted Faculty: ${ins.id.length}`)

  // 3. Kept rows that now represent a non-default track: label them with that track's detail.
  // Every row of a split program carries its track's latest detail, so its
  // signature (trackKey of detail) is stable on the next run.
  const relabel = [...targets.values()].filter((t) => (t.track || detailSplit.has(t.lineage)) && usedIds.has(t.id!)
    && (facById.get(t.id!)?.detail ?? null) !== (latest(t).detail || null))
  for (const t of relabel) await c.query(`UPDATE "Faculty" SET detail = $2, "updatedAt" = now() WHERE id = $1`, [t.id, latest(t).detail || null])
  console.log(`Relabelled kept Faculty with their track: ${relabel.length}`)

  // 4. Replace scores of every affected faculty with the planned rows.
  const affected = [...usedIds, ...mergedAway.map((f) => f.id)]
  const affectedSet = new Set(affected)
  const del = await c.query(`DELETE FROM "TcasScore" WHERE "facultyId" = ANY($1::text[])`, [affected])
  const sc = { id: [] as string[], fac: [] as string[], year: [] as number[], code: [] as (string | null)[], min: [] as number[], avg: [] as number[], max: [] as number[], seats: [] as (number | null)[] }
  for (const t of targets.values()) for (const r of t.rows) {
    sc.id.push(newId()); sc.fac.push(t.id!); sc.year.push(r.year); sc.code.push(r.programCode || null)
    // ponytail: avgScore is NOT NULL but unused since D1 — drop the column in the schema step
    sc.min.push(r.minScore); sc.avg.push((r.minScore + r.maxScore) / 2); sc.max.push(r.maxScore); sc.seats.push(r.seats > 0 ? r.seats : null)
  }
  await c.query(`INSERT INTO "TcasScore" (id, "facultyId", year, round, "programCode", "minScore", "avgScore", "maxScore", seats)
    SELECT id, f, y, 3, pc, mn, av, mx, st FROM unnest($1::text[], $2::text[], $3::int[], $4::text[], $5::float8[], $6::float8[], $7::float8[], $8::int[]) AS x(id, f, y, pc, mn, av, mx, st)`,
    [sc.id, sc.fac, sc.year, sc.code, sc.min, sc.avg, sc.max, sc.seats])
  console.log(`TcasScore: deleted ${del.rowCount}, inserted ${sc.id.length}`)

  // 5. Move references off merged-away rows, then delete them.
  const from = mergedAway.map((f) => f.id), to = mergedAway.map((f) => resolveMerge(f.id)!)
  const M = `WITH m AS (SELECT * FROM unnest($1::text[], $2::text[]) AS m(f, t))`
  const ph = await c.query(`${M} UPDATE "PredictionHistory" p SET "facultyId" = m.t FROM m WHERE p."facultyId" = m.f`, [from, to])
  await c.query(`${M} DELETE FROM "FacultyMBTIMatch" x USING m WHERE x."facultyId" = m.f
    AND EXISTS (SELECT 1 FROM "FacultyMBTIMatch" y WHERE y."facultyId" = m.t AND y."mbtiType" = x."mbtiType")`, [from, to])
  const mb = await c.query(`${M} UPDATE "FacultyMBTIMatch" x SET "facultyId" = m.t FROM m WHERE x."facultyId" = m.f`, [from, to])
  await c.query(`${M} DELETE FROM "FacultyRequirement" x USING m WHERE x."facultyId" = m.f
    AND EXISTS (SELECT 1 FROM "FacultyRequirement" y WHERE y."facultyId" = m.t)`, [from, to])
  const rq = await c.query(`${M} UPDATE "FacultyRequirement" x SET "facultyId" = m.t FROM m WHERE x."facultyId" = m.f`, [from, to])
  const dl = await c.query(`DELETE FROM "Faculty" WHERE id = ANY($1::text[])`, [from])
  console.log(`Merged-away: moved predictions ${ph.rowCount}, MBTI ${mb.rowCount}, requirements ${rq.rowCount}; deleted Faculty ${dl.rowCount}`)

  // 5b. D3 also applies to faculties outside the CSV plan; drop rows left with no
  //     scores only when nothing references them.
  const gp = await c.query(`DELETE FROM "TcasScore" WHERE "maxScore" <= 4`)
  const empty = await c.query(`DELETE FROM "Faculty" f WHERE NOT EXISTS (SELECT 1 FROM "TcasScore" s WHERE s."facultyId" = f.id)
    AND NOT EXISTS (SELECT 1 FROM "PredictionHistory" p WHERE p."facultyId" = f.id)
    AND NOT EXISTS (SELECT 1 FROM "FacultyMBTIMatch" m WHERE m."facultyId" = f.id)
    AND NOT EXISTS (SELECT 1 FROM "FacultyRequirement" r WHERE r."facultyId" = f.id)`)
  console.log(`GPAX-scale rows outside the plan: deleted ${gp.rowCount}; empty unreferenced Faculty deleted ${empty.rowCount}`)

  // 6. Verify.
  const one = async (sql: string) => (await c.query(sql)).rows[0].n as number
  const v = {
    faculties: await one(`SELECT count(*)::int n FROM "Faculty"`),
    scores: await one(`SELECT count(*)::int n FROM "TcasScore"`),
    expectedScores: sc.id.length + db.scores.filter((x) => !affectedSet.has(x.facultyId)).length - (gp.rowCount ?? 0),
    facultiesWithoutScores: await one(`SELECT count(*)::int n FROM "Faculty" f WHERE NOT EXISTS (SELECT 1 FROM "TcasScore" s WHERE s."facultyId" = f.id)`),
    dupSlugs: await one(`SELECT count(*)::int n FROM (SELECT 1 FROM "Faculty" GROUP BY "universityId", slug HAVING count(*) > 1) x`),
    gpaxRows: await one(`SELECT count(*)::int n FROM "TcasScore" WHERE "maxScore" <= 4`),
    minGtMax: await one(`SELECT count(*)::int n FROM "TcasScore" WHERE "minScore" > "maxScore"`),
    orphanPredictions: await one(`SELECT count(*)::int n FROM "PredictionHistory" p WHERE NOT EXISTS (SELECT 1 FROM "Faculty" f WHERE f.id = p."facultyId")`),
  }
  console.log("Verify:", JSON.stringify(v))
  const msu = (await c.query(`SELECT f.id, f.detail, string_agg(s.year || ':' || round(s."minScore"::numeric, 1), ' ' ORDER BY s.year) yrs
    FROM "Faculty" f JOIN "TcasScore" s ON s."facultyId" = f.id WHERE s."programCode" = '10210112220201A' GROUP BY f.id, f.detail`)).rows
  msu.forEach((r) => console.log(`  มมส. CS ${r.id} "${r.detail ?? ""}" → ${r.yrs}`))
  if (v.scores !== v.expectedScores || v.dupSlugs || v.gpaxRows || v.minGtMax || v.orphanPredictions) {
    throw new Error("Verification failed — rolling back")
  }
  return summary
}

main().catch((e) => { console.error(e); process.exit(1) })
