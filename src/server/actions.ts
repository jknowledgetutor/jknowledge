"use server"

import { revalidatePath } from "next/cache"
import { getAuthUserId } from "@/lib/auth"
import {
  getFacultiesByUniversityId,
  getFacultyRequirement,
  getFacultyWithScores,
  getCompareSlots,
  type CompareSlotData,
} from "./queries"
import { buildAdmissionResult } from "@/utils/analyze"
import { prisma } from "@/lib/prisma"
import { COMPARE_MAX_SLOTS, type AdmissionResult, type FacultyOption, type RequirementData } from "@/types/tcas"
import { getOrCreateUserId } from "@/server/ensure-user"
import { RATE_RULES, rateLimit } from "./rate-limit"

// ── Input guards — server actions are public endpoints; never trust the client ──

/** A real 0–100 TCAS score (rejects NaN, Infinity, strings). */
const isScore = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100
/** A cuid-like id — bounded so arbitrary strings can't flood cache keys. */
const isId = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 64

// ── Save an analysis result that was done while anonymous (called after sign-up) ─

export async function savePendingHistoryAction(
  facultyId: string,
  userScore: number
): Promise<void> {
  if (!isId(facultyId) || !isScore(userScore)) return
  if (!(await rateLimit("pending-history", RATE_RULES.pendingHistory))) return

  try {
    const supabaseId = await getAuthUserId()
    if (!supabaseId) return

    const faculty = await getFacultyWithScores(facultyId)
    const result  = faculty && buildAdmissionResult(faculty, userScore)
    if (!result) return
    const { chance, gap } = result

    const userId = await getOrCreateUserId(supabaseId)
    await prisma.predictionHistory.create({
      data: { userId, facultyId, userScore, chance, gap },
    })
    revalidatePath("/dashboard")
    revalidatePath("/profile")
  } catch {
    // Don't surface errors — this is best-effort migration
  }
}

// ── Delete account (called from Profile) ─────────────────────────────────────
//
// Wipes the user's DB rows, then revokes the Supabase auth user via the Admin
// API — a single server-side action. Caller signs out locally afterwards.

export async function deleteAccountAction(): Promise<{ ok: boolean }> {
  const supabaseId = await getAuthUserId()
  if (!supabaseId) return { ok: false }

  try {
    // Revoke the auth user first: if that fails, nothing is deleted and the
    // user can retry (the old order wiped their history and kept the account).
    const { createAdminClient } = await import("@/lib/supabase/admin")
    const { error } = await createAdminClient().auth.admin.deleteUser(supabaseId)
    if (error) return { ok: false }

    const user = await prisma.user.findUnique({ where: { supabaseId } })
    if (user) {
      // PredictionHistory cascades via FK; MBTIResult.userId has no cascade,
      // so we explicitly unlink it instead of deleting MBTI history — they're
      // anonymous data points.
      await prisma.$transaction([
        prisma.predictionHistory.deleteMany({ where: { userId: user.id } }),
        prisma.mBTIResult.updateMany({ where: { userId: user.id }, data: { userId: null } }),
        prisma.user.delete({ where: { id: user.id } }),
      ])
    }

    revalidatePath("/dashboard")
    revalidatePath("/profile")
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

// ── Update display name (called from Profile edit-name form) ─────────────────
// Keeps the Prisma User row in sync with the auth user_metadata the client
// just updated via supabase.auth.updateUser().

export async function updateProfileNameAction(name: string): Promise<{ ok: boolean }> {
  const supabaseId = await getAuthUserId()
  if (!supabaseId) return { ok: false }

  const trimmed = name.trim().slice(0, 200)
  try {
    await prisma.user.upsert({
      where:  { supabaseId },
      update: { name: trimmed || null },
      create: { supabaseId, name: trimmed || null },
    })
    revalidatePath("/dashboard")
    revalidatePath("/profile")
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

// ── Delete a prediction (called from Dashboard) ───────────────────────────────

export async function deletePredictionAction(predictionId: string): Promise<{ ok: boolean }> {
  if (!predictionId) return { ok: false }

  const supabaseId = await getAuthUserId()
  if (!supabaseId) return { ok: false }

  // Ownership is part of the WHERE — someone else's id deletes nothing.
  const { count } = await prisma.predictionHistory.deleteMany({
    where: { id: predictionId, user: { supabaseId } },
  })
  if (count === 0) return { ok: false }
  revalidatePath("/dashboard")
  revalidatePath("/profile")
  return { ok: true }
}

// ── Get faculties for a university (called when user picks university) ─────────

export async function fetchFacultiesAction(
  universityId: string,
  filterYear?: number
): Promise<FacultyOption[]> {
  if (!isId(universityId)) return []
  if (filterYear !== undefined && !(Number.isInteger(filterYear) && filterYear >= 2500 && filterYear <= 2600)) return []
  return getFacultiesByUniversityId(universityId, filterYear)
}

// ── Get faculty requirement weights (called when user picks faculty) ───────────

export async function getFacultyRequirementAction(
  facultyId: string
): Promise<RequirementData | null> {
  if (!isId(facultyId)) return null
  return getFacultyRequirement(facultyId)
}

// ── Run analysis (called on form submit) ──────────────────────────────────────

export async function analyzeAction(
  facultyId: string,
  userScore: number
): Promise<AdmissionResult | null> {
  if (!isId(facultyId) || !isScore(userScore)) return null

  const faculty = await getFacultyWithScores(facultyId)
  const result  = faculty && buildAdmissionResult(faculty, userScore)
  if (!result) return null
  const { chance, gap } = result

  // ── Save PredictionHistory (ถ้า user ล็อกอินอยู่) ──────────────────────────
  try {
    const supabaseId = await getAuthUserId()
    if (supabaseId) {
      const userId = await getOrCreateUserId(supabaseId)
      await prisma.predictionHistory.create({
        data: { userId, facultyId, userScore, chance, gap },
      })
      revalidatePath("/dashboard")
      revalidatePath("/profile")
    }
  } catch {
    // ไม่ block ผลลัพธ์ถ้า save ไม่ได้
  }

  return result
}

// ── Batch compare slot hydration (used on /analyze/compare load) ────────────
// Replaces per-slot getFacultyMetaAction + getFacultyRequirementAction with
// one call, so hydrating 4 slots from a shared URL is 1 round-trip, not 8.

export async function getCompareSlotsAction(
  facultyIds: string[]
): Promise<CompareSlotData[]> {
  if (!Array.isArray(facultyIds)) return []
  const ids = facultyIds.filter(isId).slice(0, COMPARE_MAX_SLOTS)
  return ids.length ? getCompareSlots(ids) : []
}

// ── Batch analyze for compare flow ────────────────────────────────────────────
// Exploratory by design — does NOT persist to PredictionHistory.
// Returns one slot per input, with null for faculties that have no historical data.

export interface CompareAnalyzeInput {
  facultyId: string
  userScore: number
}

export async function getMultipleAnalysisAction(
  entries: CompareAnalyzeInput[]
): Promise<(AdmissionResult | null)[]> {
  if (!entries.length) return []

  const capped = entries.slice(0, COMPARE_MAX_SLOTS)

  return Promise.all(
    capped.map(async ({ facultyId, userScore }) => {
      if (!isId(facultyId) || !isScore(userScore)) return null

      const faculty = await getFacultyWithScores(facultyId)
      return faculty ? buildAdmissionResult(faculty, userScore) : null
    })
  )
}
