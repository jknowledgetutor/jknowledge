"use client"

import { useState } from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"
import type { MBTIType } from "@/types/mbti"

interface MBTICharacterProps {
  type: MBTIType
  size?: number
  className?: string
  priority?: boolean
  /** Idle float loop + tap-to-wiggle. Use on hero/spotlight placements — skip for small inline avatars. */
  playful?: boolean
}

/** Illustrated character portrait for a given MBTI type, served from public/mbti/. */
export function MBTICharacter({ type, size = 160, className, priority, playful = false }: MBTICharacterProps) {
  const [wiggling, setWiggling] = useState(false)

  return (
    <Image
      src={`/mbti/${type.toLowerCase()}.svg`}
      alt={`ตัวละครประจำบุคลิกภาพ ${type}`}
      width={size}
      height={size}
      unoptimized
      priority={priority}
      onClick={
        playful
          ? () => {
              setWiggling(true)
              setTimeout(() => setWiggling(false), 550)
            }
          : undefined
      }
      className={cn(
        "select-none drop-shadow-lg",
        playful
          ? "cursor-pointer motion-safe:animate-character-float"
          : "pointer-events-none",
        wiggling && "motion-safe:animate-character-wiggle",
        className
      )}
    />
  )
}
