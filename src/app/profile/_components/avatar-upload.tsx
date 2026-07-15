"use client"

import Image from "next/image"

interface AvatarUploadProps {
  /** Avatar URL from auth user_metadata (Google photo) — null shows initials */
  initialImageUrl: string | null
  initials:        string
  fullName:        string
}

/**
 * Display-only avatar. Custom uploads were dropped in the Supabase Auth
 * migration (v1) — the Google OAuth photo or initials are shown instead.
 * Re-add uploads later via a Supabase Storage bucket if needed.
 */
export function AvatarUpload({ initialImageUrl, initials, fullName }: AvatarUploadProps) {
  return (
    <div
      className="relative h-20 w-20 flex-shrink-0 rounded-full ring-2 ring-green-500 ring-offset-2"
      aria-label="รูปโปรไฟล์"
    >
      {initialImageUrl ? (
        <Image
          src={initialImageUrl}
          alt={fullName}
          fill
          className="rounded-full object-cover"
          sizes="80px"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-green-100 text-xl font-bold text-green-700">
          {initials}
        </span>
      )}
    </div>
  )
}
