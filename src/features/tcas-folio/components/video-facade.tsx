"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { Play, Lock } from "lucide-react"
import { useAuth } from "@/features/auth/components/auth-provider"
import { cn } from "@/lib/utils"
import { getYoutubeVideoId } from "@/features/tcas-folio/utils/youtube"

const SIGN_IN_HREF = "/sign-in?redirect_url=/tcas-folio"

export function VideoFacade({
  youtubeUrl,
  title,
  playButtonClassName,
}: {
  youtubeUrl: string
  title: string
  playButtonClassName?: string
}) {
  const [playing, setPlaying] = useState(false)
  const videoId = getYoutubeVideoId(youtubeUrl)
  const { isSignedIn, isLoaded } = useAuth()

  if (playing) {
    return (
      <div className="absolute inset-0 h-full w-full">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
        {/* YouTube always renders a clickable title/channel strip on load, pause, and end —
            this shield intercepts clicks there so they don't navigate away. Native controls
            (play/pause/seek/fullscreen) stay untouched since the shield only covers the top strip. */}
        <div className="absolute inset-x-0 top-0 h-14" aria-hidden="true" />
        {/* Persistent "Watch on YouTube" logo watermark, bottom-right corner — same click-shield
            approach. Sized to clear the native fullscreen button; narrow it if it still overlaps. */}
        <div className="absolute bottom-0 right-0 h-9 w-20" aria-hidden="true" />
      </div>
    )
  }

  const locked = isLoaded && !isSignedIn

  const thumb = (
    <>
      <Image
        src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`}
        alt={title}
        fill
        className="object-cover"
        sizes="(min-width: 1024px) 50vw, 100vw"
      />
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30 transition-colors group-hover:bg-black/40">
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-white/90 text-green-700 transition-transform group-hover:scale-110",
            playButtonClassName ?? "h-12 w-12"
          )}
        >
          {locked ? <Lock className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
        </span>
        {locked && (
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-gray-700">
            เข้าสู่ระบบเพื่อดูวิดีโอ
          </span>
        )}
      </span>
    </>
  )

  if (locked) {
    return (
      <Link
        href={SIGN_IN_HREF}
        className="group absolute inset-0 h-full w-full"
        aria-label={`เข้าสู่ระบบเพื่อดูวิดีโอ ${title}`}
      >
        {thumb}
      </Link>
    )
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      className="group absolute inset-0 h-full w-full"
      aria-label={`เล่นวิดีโอ ${title}`}
    >
      {thumb}
    </button>
  )
}
