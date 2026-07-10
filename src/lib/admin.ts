import { currentUser } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"
import { isAdmin } from "./is-admin"

export { isAdmin, ADMIN_ROLE } from "./is-admin"

/**
 * Server-side admin gate. Resolves the current Clerk user and returns it when
 * they are an admin; otherwise triggers notFound() so /admin is invisible to
 * non-admins (no hint that the route exists).
 *
 * Call at the top of the admin layout and inside every admin server action
 * (defense in depth — never trust the client).
 */
export async function requireAdmin() {
  const user = await currentUser()
  if (!isAdmin(user)) notFound()
  return user
}
