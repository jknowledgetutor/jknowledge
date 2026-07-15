// Pure admin-role check — no server imports so it stays unit-testable and can
// be used on either side of the RSC boundary. The authoritative server gate is
// requireAdmin() in ./admin.ts.

export const ADMIN_ROLE = "admin"

/**
 * Minimal shape we read — works for both the Supabase client User object and
 * server-side JWT claims (both expose app_metadata). app_metadata is set only
 * via the Admin API, so users cannot grant themselves the role.
 */
type WithAppMetadata =
  | { app_metadata?: Record<string, unknown> | null }
  | null
  | undefined

/** True only when the user's Supabase app_metadata.role is exactly "admin". */
export function isAdmin(user: WithAppMetadata): boolean {
  return user?.app_metadata?.role === ADMIN_ROLE
}
