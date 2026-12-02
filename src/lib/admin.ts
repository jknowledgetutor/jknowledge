import { notFound } from "next/navigation"
import { getAuthUser } from "@/lib/auth"
import { isAdmin } from "./is-admin"

export { isAdmin, ADMIN_ROLE } from "./is-admin"

/**
 * Server-side admin gate. Resolves the current Supabase user and returns it
 * when they are an admin (app_metadata.role === "admin", set via Admin API);
 * otherwise triggers notFound() so /admin is invisible to non-admins (no hint
 * that the route exists).
 *
 * Call at the top of the admin layout and inside every admin server action
 * (defense in depth — never trust the client).
 */
export async function requireAdmin() {
  const user = await getAuthUser()
  if (!isAdmin(user)) notFound()
  return user
}
