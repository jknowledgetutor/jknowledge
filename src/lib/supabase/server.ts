import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

// Per-request server Supabase client. Always create a fresh instance per
// request — never cache in a module-level variable.
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from a Server Component — cookies can't be written there.
            // Safe to ignore: proxy.ts refreshes sessions on every request.
          }
        },
      },
    }
  )
}
