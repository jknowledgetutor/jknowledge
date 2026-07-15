import "server-only"

import { createClient } from "@supabase/supabase-js"

// Admin client with the secret key — bypasses RLS and can call
// auth.admin.* (createUser, deleteUser, updateUserById). Server-only:
// importing this from a client component fails the build.
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is not set")
  }

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
