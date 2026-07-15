"use client"

import { AlertCircle } from "lucide-react"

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
