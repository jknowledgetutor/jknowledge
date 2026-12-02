const PROBE_ORIGIN = "http://same-origin.invalid"

/**
 * Validate a post-auth redirect target to prevent open redirects. The value is
 * resolved the way a browser would (so "/\evil.com", "//evil.com" and tab/newline
 * tricks all expose their real host) and accepted only if it stays on our origin.
 * Returns the normalised path. Auth routes are skipped — bouncing back to
 * /sign-in after sign-in is useless.
 */
export function getSafeRedirect(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/")) return "/"
  let url: URL
  try {
    url = new URL(raw, PROBE_ORIGIN)
  } catch {
    return "/"
  }
  if (url.origin !== PROBE_ORIGIN) return "/"
  const path = `${url.pathname}${url.search}${url.hash}`
  if (path.startsWith("/sign-in") || path.startsWith("/sign-up")) return "/"
  return path
}

/**
 * Attach `?redirect_url=<current>` to an auth link so the user lands back where they came from
 * after signing in. Skips when current path is already an auth route or the home page.
 */
export function withRedirect(authHref: string, currentPath: string): string {
  const safe = getSafeRedirect(currentPath)
  if (safe === "/") return authHref
  return `${authHref}?redirect_url=${encodeURIComponent(safe)}`
}
