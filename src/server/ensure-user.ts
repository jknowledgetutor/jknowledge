import "server-only"

import type { User as SupabaseUser } from "@supabase/supabase-js"
import { prisma } from "@/lib/prisma"

function displayName(user: SupabaseUser): string | null {
  const meta = user.user_metadata ?? {}
  const first = typeof meta.first_name === "string" ? meta.first_name : ""
  const last = typeof meta.last_name === "string" ? meta.last_name : ""
  const joined = `${first} ${last}`.trim()
  if (joined) return joined
  if (typeof meta.full_name === "string" && meta.full_name.trim()) {
    return meta.full_name.trim()
  }
  return null
}

/**
 * Sync a Supabase auth user into the Prisma User table (webhook replacement).
 * Called from /auth/callback (OAuth), sign-up verification, and server actions.
 *
 * Fallback path: imported users (from Clerk) have a row keyed by email with
 * supabaseId null — claim that row instead of violating the email unique
 * constraint. This also self-heals rows the import script missed.
 */
export async function ensureUser(user: SupabaseUser) {
  const email = user.email ?? null
  const name = displayName(user)

  const existing = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    select: { id: true },
  })
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: { email, name },
    })
  }

  if (email) {
    const byEmail = await prisma.user.findUnique({
      where: { email },
      select: { id: true, supabaseId: true },
    })
    if (byEmail && !byEmail.supabaseId) {
      return prisma.user.update({
        where: { id: byEmail.id },
        data: { supabaseId: user.id, name },
      })
    }
  }

  return prisma.user.create({
    data: { supabaseId: user.id, email, name },
  })
}
