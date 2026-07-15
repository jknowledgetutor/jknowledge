/**
 * One-time migration: Clerk users → Supabase Auth + relink Prisma User rows.
 *
 * Usage:
 *   npx tsx scripts/migrate-clerk-users.ts --dry   # print what would happen
 *   npx tsx scripts/migrate-clerk-users.ts         # actually migrate
 *
 * Requires in .env.local: CLERK_SECRET_KEY, NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SECRET_KEY, DATABASE_URL.
 *
 * What it does per Clerk user:
 *   1. createUser in Supabase with email_confirm: true (no password set —
 *      auth is Google-only) so a later Google sign-in with the same email
 *      links to this user automatically
 *   2. Relink the Prisma User row: match by email, or by clerkId for rows
 *      created without an email (savePendingHistory create path), setting
 *      supabaseId (+ email when missing).
 *
 * Idempotent: re-running skips already-imported users (email_exists) and
 * already-linked rows.
 */

import { config } from "dotenv"
import { createClient } from "@supabase/supabase-js"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

config({ path: ".env.local" })

const DRY = process.argv.includes("--dry")

const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY

if (!CLERK_SECRET_KEY || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Missing env: CLERK_SECRET_KEY / NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY")
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
})

interface ClerkUser {
  id: string
  first_name: string | null
  last_name: string | null
  image_url: string | null
  public_metadata: Record<string, unknown>
  primary_email_address_id: string | null
  email_addresses: { id: string; email_address: string }[]
}

async function fetchAllClerkUsers(): Promise<ClerkUser[]> {
  const users: ClerkUser[] = []
  const limit = 100
  let offset = 0
  for (;;) {
    const res = await fetch(
      `https://api.clerk.com/v1/users?limit=${limit}&offset=${offset}&order_by=created_at`,
      { headers: { Authorization: `Bearer ${CLERK_SECRET_KEY}` } }
    )
    if (!res.ok) throw new Error(`Clerk API ${res.status}: ${await res.text()}`)
    const page = (await res.json()) as ClerkUser[]
    users.push(...page)
    if (page.length < limit) break
    offset += limit
  }
  return users
}

function primaryEmail(u: ClerkUser): string | null {
  const primary = u.email_addresses.find((e) => e.id === u.primary_email_address_id)
  return (primary ?? u.email_addresses[0])?.email_address?.toLowerCase() ?? null
}

/** Find an existing Supabase auth user id by email (for idempotent re-runs). */
async function findSupabaseUserByEmail(email: string): Promise<string | null> {
  // listUsers has no direct email filter pre-GoTrue v2.129; page through (fine at ~100 users)
  let page = 1
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find((u) => u.email?.toLowerCase() === email)
    if (hit) return hit.id
    if (data.users.length < 200) return null
    page++
  }
}

async function main() {
  console.log(`${DRY ? "[DRY RUN] " : ""}Fetching Clerk users…`)
  const clerkUsers = await fetchAllClerkUsers()
  console.log(`Found ${clerkUsers.length} Clerk users\n`)

  let created = 0
  let existed = 0
  let skippedNoEmail = 0
  let relinked = 0
  const failures: string[] = []

  for (const cu of clerkUsers) {
    const email = primaryEmail(cu)
    const label = email ?? cu.id

    if (!email) {
      skippedNoEmail++
      console.log(`SKIP (no email): ${cu.id}`)
      continue
    }

    const firstName = cu.first_name ?? ""
    const lastName = cu.last_name ?? ""
    const fullName = `${firstName} ${lastName}`.trim()
    const isAdminUser = cu.public_metadata?.role === "admin"

    let supabaseId: string | null = null

    if (DRY) {
      console.log(`WOULD CREATE: ${label}${isAdminUser ? " [admin]" : ""}`)
    } else {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
          ...(cu.image_url ? { avatar_url: cu.image_url } : {}),
        },
        app_metadata: isAdminUser ? { role: "admin" } : {},
      })

      if (error) {
        if (error.code === "email_exists") {
          supabaseId = await findSupabaseUserByEmail(email)
          existed++
          console.log(`EXISTS: ${label} → ${supabaseId}`)
        } else {
          failures.push(`${label}: ${error.message}`)
          console.error(`FAIL: ${label} — ${error.message}`)
          continue
        }
      } else {
        supabaseId = data.user.id
        created++
        console.log(`CREATED: ${label} → ${supabaseId}${isAdminUser ? " [admin]" : ""}`)
      }
    }

    // ── Relink Prisma row ────────────────────────────────────────────────────
    if (!DRY && supabaseId) {
      // Prefer email match; fall back to clerkId for rows created without email
      const byEmail = await prisma.user.updateMany({
        where: { email, supabaseId: null },
        data: { supabaseId },
      })
      if (byEmail.count > 0) {
        relinked += byEmail.count
      } else {
        const byClerkId = await prisma.user.updateMany({
          where: { clerkId: cu.id, supabaseId: null },
          data: { supabaseId, email },
        })
        relinked += byClerkId.count
      }
    }
  }

  // ── Post-run verification ───────────────────────────────────────────────────
  const orphaned = await prisma.user.count({
    where: { supabaseId: null, clerkId: { not: null } },
  })

  console.log(`\n──── Summary ${DRY ? "(dry run)" : ""}────`)
  console.log(`Clerk users:        ${clerkUsers.length}`)
  console.log(`Created:            ${created}`)
  console.log(`Already existed:    ${existed}`)
  console.log(`Skipped (no email): ${skippedNoEmail}`)
  console.log(`Prisma relinked:    ${relinked}`)
  console.log(`Prisma orphaned:    ${orphaned}  (rows with clerkId but no supabaseId — should be ~0)`)
  if (failures.length) {
    console.log(`Failures (${failures.length}):`)
    failures.forEach((f) => console.log(`  - ${f}`))
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
