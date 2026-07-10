// Pure admin-role check — no server imports so it stays unit-testable and can
// be used on either side of the RSC boundary. The authoritative server gate is
// requireAdmin() in ./admin.ts.

export const ADMIN_ROLE = "admin"

/** Minimal shape we read from a Clerk user object. */
type WithPublicMetadata =
  | { publicMetadata?: { role?: unknown } | null }
  | null
  | undefined

/** True only when the user's Clerk publicMetadata.role is exactly "admin". */
export function isAdmin(user: WithPublicMetadata): boolean {
  return user?.publicMetadata?.role === ADMIN_ROLE
}
