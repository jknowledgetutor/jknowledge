import "server-only"

import type { User as SupabaseUser } from "@supabase/supabase-js"
import { prisma } from "@/lib/prisma"
import { getUserDisplay } from "@/features/auth/lib/user-display"

/**
 * Internal User.id for a signed-in Supabase user. Creates a bare row if
 * ensureUser() hasn't run yet (e.g. it failed during the OAuth callback).
 */
export async function getOrCreateUserId(supabaseId: string): Promise<string> {
  const user = await prisma.user.upsert({
    where:  { supabaseId },
    update: {},
    create: { supabaseId },
    select: { id: true },
  })
  return user.id
}

/**
 * Sync a Supabase auth user into the Prisma User table (webhook replacement).
 * Called from /auth/callback after the OAuth code exchange.
 *
 * Fallback path: imported users (from Clerk) have a row keyed by email with
 * supabaseId null — claim that row instead of violating the email unique
 * constraint. This also self-heals rows the import script missed.
 */
export async function ensureUser(user: SupabaseUser) {
  const email = user.email ?? null
  const name = getUserDisplay(user).fullName || null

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
