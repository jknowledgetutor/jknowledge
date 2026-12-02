"use client"

import { openCookieSettings } from "@/lib/consent"

/** Footer entry point for changing or withdrawing cookie consent (PDPA). */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      ตั้งค่าคุกกี้
    </button>
  )
}
