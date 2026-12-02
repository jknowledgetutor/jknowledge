import { cache } from "react"
import { redirect } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"

// Server-side auth helpers (Supabase).
// - getAuthUserId(): fast path — verifies the JWT locally via getClaims()
//   (requires asymmetric signing keys enabled in the Supabase dashboard).
// - getAuthUser(): full user object from the Auth server (network call);
//   use only when user_metadata/email are actually needed.

// Both are memoised per request with React cache(): one /admin render used to
// call getUser() four times (layout + each admin query), each a network call.
export const getAuthUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return data?.claims.sub ?? null
})

export const getAuthUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return data.user
})

/** For pages that require sign-in: returns userId or redirects to /sign-in. */
export async function requireUserId(redirectTo?: string): Promise<string> {
  const userId = await getAuthUserId()
  if (!userId) {
    const target = redirectTo
      ? `/sign-in?redirect_url=${encodeURIComponent(redirectTo)}`
      : "/sign-in"
    redirect(target)
  }
  return userId
}
