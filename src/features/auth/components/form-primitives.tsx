"use client"

import { AlertCircle, Info } from "lucide-react"

// ── Error banner ──────────────────────────────────────────────────────────────

export function AuthErrorBanner({ error }: { error?: string }) {
  if (!error) return null
  return (
    <div className="animate-error-reveal mb-4 flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <span>{error}</span>
    </div>
  )
}

// ── Info banner ───────────────────────────────────────────────────────────────
// Advisory, not an error — amber tint per the brand's "no red alarm" rule
// (used for e.g. in-app-browser warnings, not validation failures).

export function AuthInfoBanner({ message }: { message?: string }) {
  if (!message) return null
  return (
    <div className="animate-error-reveal mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
      <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <span>{message}</span>
    </div>
  )
}
