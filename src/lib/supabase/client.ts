import { createBrowserClient } from "@supabase/ssr"

// Browser Supabase client — createBrowserClient returns a per-page singleton,
// so calling this in multiple components reuses the same instance.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
