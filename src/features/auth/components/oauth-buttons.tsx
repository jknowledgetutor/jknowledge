"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { GoogleIcon } from "../icons"

// Google-only for launch (Supabase Auth migration). LINE/Apple/Facebook/X
// were removed — re-add here as Supabase providers when they return.
type Strategy = "google"

interface OAuthButtonsProps {
  /**
   * Triggered when the user picks a provider. The caller wires this to
   * supabase.auth.signInWithOAuth so the redirect target (sign-in vs sign-up
   * context) is decided by the page, not this component.
   */
  onSelect: (strategy: Strategy) => Promise<void> | void
  disabled?: boolean
}

export function OAuthButtons({ onSelect, disabled }: OAuthButtonsProps) {
  const [pending, setPending] = useState<Strategy | null>(null)

  async function handle(strategy: Strategy) {
    if (disabled || pending) return
    setPending(strategy)
    try {
      await onSelect(strategy)
    } finally {
      // If the redirect fires the page unmounts, this is unreachable.
      // If it fails (e.g. popup blocked), restore the button.
      setPending(null)
    }
  }

  const isDisabled = !!disabled || !!pending

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => handle("google")}
        disabled={isDisabled}
        className={cn(
          "flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700",
          "transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[var(--ease-out-quart)]",
          "hover:border-gray-400 hover:bg-gray-50 hover:shadow-[0_4px_12px_oklch(0_0_0/0.06)]",
          "active:scale-[0.97]",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-green-200 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
        )}
      >
        <GoogleIcon className="h-5 w-5" />
        <span>{pending === "google" ? "กำลังเปิด Google..." : "เข้าด้วย Google"}</span>
      </button>
    </div>
  )
}
