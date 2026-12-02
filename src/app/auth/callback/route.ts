import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { ensureUser } from "@/server/ensure-user"
import { getSafeRedirect } from "@/features/auth/lib/validation"

// OAuth (PKCE) return leg: Google → Supabase → here. Exchanges the one-time
// code for a session cookie, syncs the Prisma User row, then bounces to the
// original destination with ?auth_event=signed_in so the client can run
// anonymous-data migration (AuthProvider handles the flag).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get("code")
  const next = getSafeRedirect(searchParams.get("next"))

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      try {
        await ensureUser(data.user)
      } catch (e) {
        // The session is already set — don't show a 500 for a profile-row
        // hiccup. The analyze/MBTI actions upsert the row again on first use.
        console.error("[auth/callback] ensureUser failed", e)
      }
      const target = new URL(next, origin)
      target.searchParams.set("auth_event", "signed_in")
      return NextResponse.redirect(target)
    }
  }

  return NextResponse.redirect(new URL("/sign-in?error=oauth", origin))
}
