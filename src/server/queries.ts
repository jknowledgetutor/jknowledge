import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"
import { campusLabel, displayProgram, looseFacultyKey, normalizeDetail, normalizeMajor } from "@/lib/normalize-faculty"
import {
  getCanonicalMajorKey,
  majorSlugFromFaculty,
  majorSlugFromKey,
  parseMajorSlug,
  type CanonicalMajorParts,
} from "@/lib/major-canonical"
import type {
  FacultyField,
  FacultyPreview,
  FacultyWithScores,
  RequirementData,
  University,
  UniversityWithStats,
  YearlyScore,
} from "@/types/tcas"

// ── Latest TCAS year ──────────────────────────────────────────────────────────

export const getLatestTcasYear = unstable_cache(
  async (): Promise<number | null> => {
    const result = await prisma.tcasScore.aggregate({ _max: { year: true } })
    return result._max.year ?? null
  },
  ["tcas-latest-year"],
  { revalidate: 3600, tags: ["tcas-scores"] }
)

// ── Faculty helpers (internal) ────────────────────────────────────────────────

/**
 * Deduplicate faculty rows by a loose semantic key (handles "หลักสูตร" prefix,
 * embedded uni name, degree-type parens, default "ภาคปกติ" / "ภาษาไทย"). Keeps
 * the row with the most scores so the surviving row carries the richest
 * history. `uniName` is required for the embedded-uni-suffix strip.
 */
function deduplicateFacultyRows<T extends {
  name: string
  program: string
  majorName: string | null
  detail: string | null
  campus: string | null
  _count: { scores: number }
}>(rows: T[], uniName: string): T[] {
  const seen = new Map<string, T>()
  for (const f of rows) {
    // Campus is part of identity: วพบ. lists the same program at 30 colleges.
    const key = `${looseFacultyKey(f, uniName)}|${f.campus ?? ""}`
    const existing = seen.get(key)
    if (!existing || f._count.scores > existing._count.scores) {
      seen.set(key, f)
    }
  }
  return [...seen.values()]
}

/** Sort faculty rows by name → program → majorName (Thai locale) */
function sortFacultyRows<T extends { name: string; program: string; majorName: string | null }>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) =>
    `${a.name}|${a.program}|${a.majorName ?? ""}`.localeCompare(
      `${b.name}|${b.program}|${b.majorName ?? ""}`,
      "th"
    )
  )
}

/**
 * Display program per row. Rows whose full label (name · program · major · detail)
 * still collides on the same page fall back to the raw program text, so users
 * never see two identical entries with different scores.
 */
function distinctPrograms<T extends {
  name: string
  program: string
  majorName: string | null
  detail: string | null
  campus: string | null
}>(rows: T[]): Map<T, string> {
  const label = (f: T, program: string) =>
    [f.name, program, normalizeMajor(f.majorName), normalizeDetail(f.detail, f.name), f.campus ?? ""].join("|")
  const counts = new Map<string, number>()
  for (const f of rows) {
    const k = label(f, displayProgram(f.program))
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return new Map(rows.map((f) => {
    const shown = displayProgram(f.program)
    return [f, counts.get(label(f, shown))! > 1 ? f.program.replace(/\s+/g, " ").trim() : shown]
  }))
}

/** Campus labels for a list — only when the university spans 2+ campuses. */
function campusesIfMany<T extends { campus: string | null }>(rows: T[]): Map<T, string | undefined> {
  const many = new Set(rows.map((f) => f.campus ?? "")).size > 1
  return new Map(rows.map((f) => [f, many ? campusLabel(f.campus) || undefined : undefined]))
}

// ── Universities ──────────────────────────────────────────────────────────────

export const getUniversities = unstable_cache(
  async (): Promise<University[]> => {
    const rows = await prisma.university.findMany({ orderBy: { name: "asc" } })
    return rows.map((u) => ({
      id: u.id,
      slug: u.slug,
      name: u.name,
      shortName: u.shortName,
      location: u.location,
      color: u.color,
      logoUrl: u.logoUrl ?? undefined,
    }))
  },
  ["universities-list"],
  { revalidate: 3600, tags: ["universities"] }
)

/** /scores — grid page: unis + faculty count */
export const getUniversitiesWithStats = unstable_cache(
  async (): Promise<UniversityWithStats[]> => {
    const [rows, latestYear] = await Promise.all([
      prisma.university.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { faculties: true } } },
      }),
      getLatestTcasYear(),
    ])
    return rows.map((u) => ({
      id: u.id,
      slug: u.slug,
      name: u.name,
      shortName: u.shortName,
      location: u.location,
      color: u.color,
      logoUrl: u.logoUrl ?? undefined,
      facultyCount: u._count.faculties,
      latestYear,
    }))
  },
  ["universities-with-stats"],
  { revalidate: 3600, tags: ["universities"] }
)

/** /scores/[uniSlug] — university header */
export const getUniversityBySlug = unstable_cache(
  async (slug: string): Promise<University | null> => {
    const u = await prisma.university.findUnique({ where: { slug } })
    if (!u) return null
    return {
      id: u.id,
      slug: u.slug,
      name: u.name,
      shortName: u.shortName,
      location: u.location,
      color: u.color,
      logoUrl: u.logoUrl ?? undefined,
    }
  },
  ["university-by-slug"],
  { revalidate: 3600, tags: ["universities"] }
)

/** /scores/[uniSlug] — faculty list with latest score only (not all historical scores) */
export const getFacultiesByUniSlug = unstable_cache(
  async (uniSlug: string): Promise<FacultyPreview[]> => {
    // Filter by relation in a single roundtrip instead of doing
    // findUnique(uni) → findMany(faculty).
    const rows = await prisma.faculty.findMany({
      where:   { university: { slug: uniSlug } },
      orderBy: { name: "asc" },
      include: {
        scores:     { orderBy: { year: "desc" }, take: 1 },
        _count:     { select: { scores: true } },
        university: { select: { name: true } },
      },
    })
    const uniName = rows[0]?.university.name ?? ""
    const list = sortFacultyRows(deduplicateFacultyRows(rows, uniName))
    const programs = distinctPrograms(list)
    const campuses = campusesIfMany(list)

    return list.map((f) => {
        const latest = f.scores[0] ?? null
        return {
          id: f.id,
          slug: f.slug,
          name: f.name,
          program: programs.get(f)!,
          campus: campuses.get(f),
          majorName: normalizeMajor(f.majorName) || undefined,
          detail: normalizeDetail(f.detail, f.name) || undefined,
          field: f.field as unknown as FacultyField,
          latestYear: latest?.year ?? null,
          latestMinScore: latest?.minScore ?? null,
          latestSeats: latest?.seats ?? null,
          scoreCount: f._count.scores,
        }
      })
  },
  ["faculties-by-uni-slug"],
  { revalidate: 1800, tags: ["faculties"] }
)

// ── Faculties (for Analyze form) ──────────────────────────────────────────────

export const getFacultiesByUniversityId = unstable_cache(
  async (universityId: string, filterYear?: number) => {
    const rows = await prisma.faculty.findMany({
      where: {
        universityId,
        ...(filterYear ? { scores: { some: { year: filterYear } } } : {}),
      },
      orderBy: { name: "asc" },
      include: {
        _count:     { select: { scores: true } },
        university: { select: { name: true } },
      },
    })
    const uniName = rows[0]?.university.name ?? ""
    const list = sortFacultyRows(deduplicateFacultyRows(rows, uniName))
    const programs = distinctPrograms(list)
    const campuses = campusesIfMany(list)

    return list.map((f) => ({
        id: f.id,
        universityId: f.universityId,
        name: f.name,
        program: programs.get(f)!,
        campus: campuses.get(f),
        majorName: normalizeMajor(f.majorName) || undefined,
        detail: normalizeDetail(f.detail, f.name) || undefined,
        field: f.field as unknown as FacultyField,
      }))
  },
  ["faculties-by-university-id"],
  { revalidate: 1800, tags: ["faculties"] }
)

// ── Faculty Requirement (weights) ─────────────────────────────────────────────

export const getFacultyRequirement = unstable_cache(
  async (facultyId: string): Promise<RequirementData | null> => {
    const row = await prisma.facultyRequirement.findUnique({
      where: { facultyId },
    })
    if (!row) return null
    return {
      year:        row.year,
      weights:     row.weights as Record<string, number>,
      estMinScore: row.estMinScore ?? null,
    }
  },
  ["faculty-requirement"],
  { revalidate: 3600, tags: ["faculties"] }
)

// ── Batch compare slot hydration ──────────────────────────────────────────────
// Meta + requirement for every slot in one query, instead of 2 calls/faculty.

export interface CompareSlotData {
  id:           string
  name:         string
  program:      string
  majorName?:   string
  detail?:      string
  campus?:      string
  universityId: string
  requirement:  RequirementData | null
}

export async function getCompareSlots(facultyIds: string[]): Promise<CompareSlotData[]> {
  const ids = [...new Set(facultyIds.filter(Boolean))]
  if (!ids.length) return []

  const rows = await prisma.faculty.findMany({
    where:  { id: { in: ids } },
    select: {
      id:           true,
      universityId: true,
      name:         true,
      program:      true,
      majorName:    true,
      detail:       true,
      campus:       true,
      requirement:  { select: { year: true, weights: true, estMinScore: true } },
    },
  })

  const byId = new Map(rows.map((r) => [r.id, r]))

  // Preserve slot order from the caller; drop ids with no matching faculty.
  return ids.flatMap((id) => {
    const r = byId.get(id)
    if (!r) return []
    return [{
      id:           r.id,
      universityId: r.universityId,
      name:         r.name,
      program:      displayProgram(r.program),
      majorName:    normalizeMajor(r.majorName) || undefined,
      detail:       normalizeDetail(r.detail, r.name) || undefined,
      campus:       campusLabel(r.campus) || undefined,
      requirement:  r.requirement
        ? {
            year:        r.requirement.year,
            weights:     r.requirement.weights as Record<string, number>,
            estMinScore: r.requirement.estMinScore ?? null,
          }
        : null,
    }]
  })
}

// ── Faculty + Scores (for Analyze action) ────────────────────────────────────

// NOTE: include facultyId in keyParts so each id gets its own cache entry.
// Without this, Next.js 16 + Turbopack was returning a cached null for any input
// after the first call with an invalid id — turning every faculty page into a 404.
async function _getFacultyWithScores(facultyId: string): Promise<FacultyWithScores | null> {
  const f = await prisma.faculty.findUnique({
    where: { id: facultyId },
    include: {
      university: true,
      scores: { orderBy: { year: "asc" } },
    },
  })
  if (!f) return null

  return {
    id: f.id,
    universityId: f.universityId,
    slug: f.slug,
    name: f.name,
    program: displayProgram(f.program),
    majorName: normalizeMajor(f.majorName) || undefined,
    detail: normalizeDetail(f.detail, f.name) || undefined,
    field: f.field as unknown as FacultyField,
    campus: campusLabel(f.campus) || undefined,
    majorSlug: majorSlugFromFaculty(f),
    university: {
      id: f.university.id,
      slug: f.university.slug,
      name: f.university.name,
      shortName: f.university.shortName,
      location: f.university.location,
      color: f.university.color,
      logoUrl: f.university.logoUrl ?? undefined,
    },
    scores: f.scores.map((s) => ({
      year: s.year,
      minScore: s.minScore,
      maxScore: s.maxScore ?? undefined,
      seats: s.seats ?? undefined,
    })),
  }
}

export async function getFacultyWithScores(
  facultyId: string
): Promise<FacultyWithScores | null> {
  // Per-id keyParts — guards against the "shared cache key returns stale null" bug.
  return unstable_cache(
    () => _getFacultyWithScores(facultyId),
    ["faculty-with-scores-v3", facultyId], // v3: added campus (v2: majorSlug)
    { revalidate: 1800, tags: ["faculties", "tcas-scores"] }
  )()
}

// ── Major comparison (Phase 2) ───────────────────────────────────────────────
// All universities that offer the same canonical major, with their latest stats
// and full year history (for ranking + sparklines on the comparison page).

export interface MajorComparisonEntry {
  facultyId:        string
  facultyName:      string
  program:          string
  majorName?:       string
  detail?:          string
  university:       University
  latestYear:       number | null
  latestMinScore:   number | null
  latestMaxScore:   number | null
  latestSeats:      number | null
  scoreCount:       number
  scores:           YearlyScore[]
  /** mytcas weights JSON — used client-side to compute the user's expected
   *  score for THIS faculty's grading scheme. Null when the faculty has no
   *  imported requirement record yet (older years / niche programs). */
  requirementWeights: Record<string, unknown> | null
}

export interface MajorComparisonResult {
  parts:      CanonicalMajorParts
  entries:    MajorComparisonEntry[]
  totalSeats: number | null
  uniCount:   number
}

async function _getMajorComparison(slug: string): Promise<MajorComparisonResult | null> {
  const parts = parseMajorSlug(slug)
  if (!parts) return null

  // Filter by name in SQL (cheap), then match the canonical key in JS to enforce
  // the same specialty resolution as getPopularMajorSlugs (majorName falls back
  // to normalized program). Doing this in SQL would require a CASE expression
  // per row — Prisma can't express that cleanly, and the working set per name
  // is small (typically < 200 rows).
  const rows = await prisma.faculty.findMany({
    where: { name: parts.name },
    include: {
      university:  true,
      scores:      { orderBy: { year: "asc" } },
      requirement: true,
    },
  })
  const expectedKey = getCanonicalMajorKey({
    name:      parts.name,
    majorName: parts.specialty,
  })
  const filtered = rows.filter((f) => getCanonicalMajorKey(f) === expectedKey)
  if (filtered.length === 0) return null

  // Dedupe by university: a uni can have multiple Faculty rows for the same
  // major (different programCode across years, or international vs regular
  // variants). Keep the row with the most scores — usually the most-complete
  // history.
  const byUni = new Map<string, typeof filtered[number]>()
  for (const f of filtered) {
    const existing = byUni.get(f.universityId)
    if (!existing || f.scores.length > existing.scores.length) {
      byUni.set(f.universityId, f)
    }
  }

  const entries: MajorComparisonEntry[] = [...byUni.values()].map((f) => {
    const sorted = [...f.scores].sort((a, b) => b.year - a.year)
    const latest = sorted[0] ?? null
    return {
      facultyId:   f.id,
      facultyName: f.name,
      program:     displayProgram(f.program),
      majorName:   normalizeMajor(f.majorName) || undefined,
      detail:      normalizeDetail(f.detail, f.name) || undefined,
      university: {
        id:        f.university.id,
        slug:      f.university.slug,
        name:      f.university.name,
        shortName: f.university.shortName,
        location:  f.university.location,
        color:     f.university.color,
        logoUrl:   f.university.logoUrl ?? undefined,
      },
      latestYear:     latest?.year     ?? null,
      latestMinScore: latest?.minScore ?? null,
      latestMaxScore: latest?.maxScore ?? null,
      latestSeats:    latest?.seats    ?? null,
      scoreCount:     f.scores.length,
      scores: f.scores.map((s) => ({
        year:     s.year,
        minScore: s.minScore,
        maxScore: s.maxScore ?? undefined,
        seats:    s.seats    ?? undefined,
      })),
      requirementWeights: f.requirement?.weights
        ? (f.requirement.weights as Record<string, unknown>)
        : null,
    }
  })

  // Sort entries by latest min score ascending (easiest first) — the most
  // useful order for a student deciding which uni to target.
  entries.sort((a, b) => {
    const am = a.latestMinScore ?? Infinity
    const bm = b.latestMinScore ?? Infinity
    return am - bm
  })

  const totalSeats = entries.reduce<number | null>((acc, e) => {
    if (e.latestSeats == null) return acc
    return (acc ?? 0) + e.latestSeats
  }, null)

  return {
    parts,
    entries,
    totalSeats,
    uniCount: entries.length,
  }
}

export async function getMajorComparison(slug: string): Promise<MajorComparisonResult | null> {
  // Cache key suffix bumped when canonical key derivation changes — old "null"
  // cache entries from a previous key shape must not leak into new requests.
  return unstable_cache(
    () => _getMajorComparison(slug),
    ["major-comparison", "v2", slug],
    { revalidate: 3600, tags: ["faculties", "tcas-scores"] }
  )()
}

// ── Popular major slugs (sitemap + suggestion lists) ─────────────────────────
// Returns major canonical slugs offered at ≥ minUniCount universities, ordered
// by participation count desc. Used by the sitemap to nudge SEO toward the
// most search-worthy comparison pages.

export const getPopularMajorSlugs = unstable_cache(
  async (minUniCount = 3, limit = 60): Promise<Array<{ slug: string; uniCount: number }>> => {
    // Need program too — canonical key now derives specialty from majorName OR
    // the normalized program (see lib/major-canonical.ts).
    const rows = await prisma.faculty.findMany({
      select: {
        name:         true,
        program:      true,
        majorName:    true,
        universityId: true,
      },
    })

    const buckets = new Map<string, Set<string>>()
    for (const r of rows) {
      const key = getCanonicalMajorKey(r)
      if (!buckets.has(key)) buckets.set(key, new Set())
      buckets.get(key)!.add(r.universityId)
    }

    return [...buckets.entries()]
      .map(([key, unis]) => ({ slug: majorSlugFromKey(key), uniCount: unis.size }))
      .filter((m) => m.uniCount >= minUniCount)
      .sort((a, b) => b.uniCount - a.uniCount)
      .slice(0, limit)
  },
  ["popular-major-slugs", "v2"],  // bumped cache key — old shape (no program) is stale
  { revalidate: 86400, tags: ["faculties"] }
)

// ── Profile stats ─────────────────────────────────────────────────────────────

export type ProfileStats = {
  totalAnalyses: number
  highChanceCount: number
  firstAnalysisAt: Date | null
  joinedAt: Date | null
}

export async function getProfileStats(supabaseId: string): Promise<ProfileStats> {
  // Single roundtrip: pull the user, their createdAt, and an aggregate of
  // their predictions in one parallel batch. Avoids the previous 4-query chain
  // (findUnique → 2× count → findFirst).
  const user = await prisma.user.findUnique({
    where:  { supabaseId },
    select: { id: true, createdAt: true },
  })
  if (!user) return { totalAnalyses: 0, highChanceCount: 0, firstAnalysisAt: null, joinedAt: null }

  // One groupBy gets both total and per-chance counts in a single query.
  // Parallel with firstAnalysisAt for minimum wall-clock time.
  const [grouped, first] = await Promise.all([
    prisma.predictionHistory.groupBy({
      by:      ["chance"],
      where:   { userId: user.id },
      _count:  { _all: true },
    }),
    prisma.predictionHistory.findFirst({
      where:   { userId: user.id },
      orderBy: { createdAt: "asc" },
      select:  { createdAt: true },
    }),
  ])

  let total = 0
  let highChance = 0
  for (const g of grouped) {
    total += g._count._all
    if (g.chance === "high") highChance = g._count._all
  }

  return {
    totalAnalyses:   total,
    highChanceCount: highChance,
    firstAnalysisAt: first?.createdAt ?? null,
    joinedAt:        user.createdAt,
  }
}

// ── Min-scores landing page ───────────────────────────────────────────────────

export type MinScoreEntry = {
  facultyId:     string
  facultyName:   string
  program:       string
  majorName:     string | null
  field:         string
  minScore:      number
  year:          number
  universitySlug: string
  universityName: string
  universityShortName: string
}

/** Lowest TCAS cutoff per faculty for the latest year — for SEO landing page */
export const getMinScoresLatest = unstable_cache(
  async (limit = 500): Promise<MinScoreEntry[]> => {
    const latestYear = await getLatestTcasYear()
    if (!latestYear) return []

    const rows = await prisma.tcasScore.findMany({
      where:   { year: latestYear, minScore: { gt: 0 } },
      orderBy: { minScore: "asc" },
      take:    limit,
      include: {
        faculty: {
          select: {
            id: true, name: true, program: true, majorName: true, field: true,
            university: { select: { slug: true, name: true, shortName: true } },
          },
        },
      },
    })

    return rows.map((r) => ({
      facultyId:           r.faculty.id,
      facultyName:         r.faculty.name,
      program:             displayProgram(r.faculty.program),
      majorName:           normalizeMajor(r.faculty.majorName) || null,
      field:               r.faculty.field as string,
      minScore:            r.minScore,
      year:                r.year,
      universitySlug:      r.faculty.university.slug,
      universityName:      r.faculty.university.name,
      universityShortName: r.faculty.university.shortName,
    }))
  },
  ["min-scores-latest"],
  { revalidate: 3600, tags: ["tcas-scores"] }
)

// ── Latest MBTI for a user ────────────────────────────────────────────────────

export type LatestMBTI = {
  type: string
  nickname: string
  emoji: string
  color: string
  takenAt: Date
}

export async function getLatestMBTIForUser(supabaseId: string): Promise<LatestMBTI | null> {
  const user = await prisma.user.findUnique({
    where:  { supabaseId },
    select: { id: true },
  })
  if (!user) return null

  const result = await prisma.mBTIResult.findFirst({
    where:   { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { profile: { select: { nickname: true, emoji: true, color: true } } },
  })
  if (!result) return null

  return {
    type:     result.mbtiType,
    nickname: result.profile.nickname,
    emoji:    result.profile.emoji,
    color:    result.profile.color,
    takenAt:  result.createdAt,
  }
}

// ── Combined profile-page data (one user lookup, parallel sub-queries) ────────

export async function getProfilePageData(supabaseId: string): Promise<{
  stats: ProfileStats
  mbti:  LatestMBTI | null
}> {
  const user = await prisma.user.findUnique({
    where:  { supabaseId },
    select: { id: true, createdAt: true },
  })
  if (!user) {
    return {
      stats: { totalAnalyses: 0, highChanceCount: 0, firstAnalysisAt: null, joinedAt: null },
      mbti:  null,
    }
  }

  const [grouped, first, mbtiRow] = await Promise.all([
    prisma.predictionHistory.groupBy({
      by:     ["chance"],
      where:  { userId: user.id },
      _count: { _all: true },
    }),
    prisma.predictionHistory.findFirst({
      where:   { userId: user.id },
      orderBy: { createdAt: "asc" },
      select:  { createdAt: true },
    }),
    prisma.mBTIResult.findFirst({
      where:   { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { profile: { select: { nickname: true, emoji: true, color: true } } },
    }),
  ])

  let total = 0
  let highChance = 0
  for (const g of grouped) {
    total += g._count._all
    if (g.chance === "high") highChance = g._count._all
  }

  return {
    stats: {
      totalAnalyses:   total,
      highChanceCount: highChance,
      firstAnalysisAt: first?.createdAt ?? null,
      joinedAt:        user.createdAt,
    },
    mbti: mbtiRow
      ? {
          type:     mbtiRow.mbtiType,
          nickname: mbtiRow.profile.nickname,
          emoji:    mbtiRow.profile.emoji,
          color:    mbtiRow.profile.color,
          takenAt:  mbtiRow.createdAt,
        }
      : null,
  }
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export type PredictionHistoryItem = {
  id:           string
  userScore:    number
  chance:       "high" | "competitive" | "low"
  gap:          number
  createdAt:    Date
  faculty: {
    id:         string
    name:       string
    program:    string
    majorName:  string | null
    detail:     string | null
    university: { name: string; slug: string; color: string }
  }
}

// Consolidated into getDashboardPageData (src/server/dashboard-queries.ts), which
// fetches the user + predictions in the same query it needs for other dashboard data.
