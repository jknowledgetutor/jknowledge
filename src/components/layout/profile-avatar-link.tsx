"use client"

import Link from "next/link"
import Image from "next/image"
import { useAuth } from "@/features/auth/components/auth-provider"

/**
 * Replaces Clerk's <UserButton> — a simple avatar link to /profile.
 * Uses the OAuth photo from user_metadata if available, otherwise initials.
 */
export function ProfileAvatarLink({ size = 36 }: { size?: number }) {
  const { user, isLoaded } = useAuth()

  if (!isLoaded || !user) return null

  const meta = user.user_metadata ?? {}
  const firstName = typeof meta.first_name === "string" ? meta.first_name : ""
  const lastName = typeof meta.last_name === "string" ? meta.last_name : ""
  const fullName =
    [firstName, lastName].filter(Boolean).join(" ") ||
    (typeof meta.full_name === "string" ? meta.full_name : "")
  const initials = (fullName[0] ?? user.email?.[0] ?? "U").toUpperCase()
  const imageUrl =
    (typeof meta.avatar_url === "string" && meta.avatar_url) ||
    (typeof meta.picture === "string" && meta.picture) ||
    null

  return (
    <Link
      href="/profile"
      aria-label="โปรไฟล์ของฉัน"
      className="relative flex-shrink-0 rounded-full ring-2 ring-green-600 ring-offset-2 ring-offset-white transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-green-400"
      style={{ width: size, height: size }}
    >
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={fullName || "โปรไฟล์"}
          fill
          className="rounded-full object-cover"
          sizes={`${size}px`}
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center rounded-full bg-green-100 text-xs font-bold text-green-700"
          aria-hidden="true"
        >
          {initials}
        </span>
      )}
    </Link>
  )
}
