"use client"

// ── Cookie consent state — PDPA-compliant ────────────────────────────────────
// User must opt in to analytics + marketing cookies. Essential cookies
// (auth, security) always load. Consent is persisted in localStorage and
// versioned so we can re-prompt when our policy changes.

export const CONSENT_KEY = "jknowledge:cookie-consent:v1"
export const CONSENT_VERSION = "1.0"

export type ConsentCategory = "essential" | "analytics" | "marketing"

export interface ConsentState {
  essential:   true               // always true — cannot be turned off
  analytics:   boolean            // GA, Vercel SpeedInsights
  marketing:   boolean            // Meta Pixel
  consentedAt: string             // ISO timestamp
  version:     string             // policy version at time of consent
}

const DEFAULT_DENY: ConsentState = {
  essential:   true,
  analytics:   false,
  marketing:   false,
  consentedAt: "",
  version:     CONSENT_VERSION,
}

export function readConsent(): ConsentState | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ConsentState>
    if (parsed.version !== CONSENT_VERSION) return null  // policy changed → re-prompt
    return {
      ...DEFAULT_DENY,
      ...parsed,
      essential: true,    // enforce
      version:   CONSENT_VERSION,
    } as ConsentState
  } catch {
    return null
  }
}

/** Lets any "ตั้งค่าคุกกี้" link reopen the consent dialog (PDPA: consent must be withdrawable). */
export const OPEN_COOKIE_SETTINGS_EVENT = "open-cookie-settings"

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT))
}

const TRACKING_COOKIE = /^(_ga|_gid|_gat|_fbp|_fbc)/

/** Expire GA / Meta cookies on this host and its parent domain. */
function clearTrackingCookies() {
  const host = window.location.hostname
  const domains = ["", host, `.${host.split(".").slice(-2).join(".")}`]
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim()
    if (!name || !TRACKING_COOKIE.test(name)) continue
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`
    }
  }
}

export function writeConsent(partial: Partial<Omit<ConsentState, "essential" | "version">>) {
  if (typeof window === "undefined") return
  const prev = readConsent()
  const next: ConsentState = {
    ...DEFAULT_DENY,
    ...(readConsent() ?? {}),
    ...partial,
    essential:   true,
    consentedAt: new Date().toISOString(),
    version:     CONSENT_VERSION,
  }
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(next))
    // Notify listeners (banner, analytics loader) of the change
    window.dispatchEvent(new CustomEvent("consent-change", { detail: next }))
  } catch {
    // private mode / quota — best effort
  }

  // Withdrawal: GA / Pixel are already loaded in this page and keep sending until
  // it unloads, so drop their cookies and reload to start clean.
  const withdrew = !!prev?.consentedAt &&
    ((prev.analytics && !next.analytics) || (prev.marketing && !next.marketing))
  if (withdrew) {
    clearTrackingCookies()
    window.location.reload()
  }
}

export function acceptAll() {
  writeConsent({ analytics: true, marketing: true })
}

export function acceptEssentialOnly() {
  writeConsent({ analytics: false, marketing: false })
}
