"use client"

import Link from "next/link"
import Image from "next/image"
import { useAuth } from "@/features/auth/components/auth-provider"
import { getUserDisplay } from "@/features/auth/lib/user-display"

/**
 * Avatar link to /profile.
 * Uses the OAuth photo from user_metadata if available, otherwise initials.
 */
export function ProfileAvatarLink({ size = 36 }: { size?: number }) {
  const { user, isLoaded } = useAuth()

  if (!isLoaded || !user) return null

  const { fullName, initials, avatarUrl: imageUrl } = getUserDisplay(user)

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
