"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import type { AdmissionChance } from "@/types/tcas"
import { MapPin } from "lucide-react"

interface ScorePositionBarProps {
  userScore: number
  minScore: number
  /** เกณฑ์โอกาสสูง (ประมาณการ) — null = ข้อมูลไม่พอ ไม่แสดงโซนโอกาสสูง */
  highThreshold: number | null
  chance: AdmissionChance
}

export function ScorePositionBar({
  userScore,
  minScore,
  highThreshold,
  chance,
}: ScorePositionBarProps) {
  // แสดงในช่วง minScore-8 ถึง เกณฑ์โอกาสสูง+8 เพื่อให้เห็นชัด
  const upper    = highThreshold ?? minScore
  const rangeMin = Math.max(0, minScore - 8)
  const rangeMax = Math.min(100, upper + 8)
  const range = Math.max(1, rangeMax - rangeMin)

  const toPercent = (val: number) =>
    Math.min(100, Math.max(0, ((val - rangeMin) / range) * 100))

  const userPct = toPercent(userScore)
  const minPct = toPercent(minScore)
  const highPct = highThreshold !== null ? toPercent(highThreshold) : 100

  // Hero moment: dot slides from 0% → userPct on mount.
  // Initial render uses left:0 so the transition has somewhere to come from.
  // Reduced-motion users skip the slide entirely.
  const [dotMounted, setDotMounted] = useState(false)
  useEffect(() => {
    if (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDotMounted(true)
      return
    }
    const id = requestAnimationFrame(() => setDotMounted(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const barColor: Record<AdmissionChance, string> = {
    high: "bg-green-500",
    competitive: "bg-yellow-400",
    low: "bg-slate-400",
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
        <MapPin className="h-4 w-4" />
        ตำแหน่งคะแนนของคุณ
      </div>

      {/* Bar — pt-5/pb-6 give room for -top-5 labels above and -bottom-5 user score label below */}
      <div className="px-1 pt-5 pb-6">
      <div className="relative h-6 w-full rounded-full bg-gray-100 overflow-visible">
        {/* Zone: low (0 → minScore) — slate, ไม่ใช่ alarm สีแดง */}
        <div
          className="absolute top-0 left-0 h-full rounded-l-full bg-slate-100"
          style={{ width: `${minPct}%` }}
        />
        {/* Zone: competitive (minScore → highThreshold) */}
        <div
          className={cn("absolute top-0 h-full bg-yellow-100", highThreshold === null && "rounded-r-full")}
          style={{ left: `${minPct}%`, width: `${highPct - minPct}%` }}
        />
        {/* Zone: high (highThreshold →) */}
        {highThreshold !== null && (
          <div
            className="absolute top-0 right-0 h-full rounded-r-full bg-green-100"
            style={{ left: `${highPct}%` }}
          />
        )}

        {/* minScore marker — label pinned left if near edge */}
        <div
          className="absolute top-0 h-full w-0.5 bg-slate-400"
          style={{ left: `${minPct}%` }}
        >
          <span
            className="absolute -top-5 whitespace-nowrap text-xs text-slate-500"
            style={{
              left: minPct < 15 ? "0" : "50%",
              transform: minPct < 15 ? "none" : "translateX(-50%)",
            }}
          >
          คะแนนขั้นต่ำ  {minScore.toFixed(0)}
          </span>
        </div>

        {/* highThreshold marker — label pinned below to avoid colliding with minScore label above */}
        {highThreshold !== null && (
          <div
            className="absolute top-0 h-full w-0.5 bg-yellow-500"
            style={{ left: `${highPct}%` }}
          >
            <span
              className="absolute -bottom-5 whitespace-nowrap text-xs text-yellow-700"
              style={{
                right: highPct > 85 ? "0" : "auto",
                left: highPct > 85 ? "auto" : highPct < 15 ? "0" : "50%",
                transform: highPct > 85 || highPct < 15 ? "none" : "translateX(-50%)",
              }}
            >
              เกณฑ์โอกาสสูง {highThreshold.toFixed(0)}
            </span>
          </div>
        )}

        {/* User score dot — slides from 0% to final position on mount */}
        <div
          className={cn(
            "absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-5 w-5 rounded-full border-2 border-white shadow-md z-10",
            "transition-[left,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
            barColor[chance]
          )}
          style={{
            left: dotMounted ? `${userPct}%` : "0%",
            opacity: dotMounted ? 1 : 0,
          }}
        >
          <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-bold text-gray-700">
            {userScore.toFixed(1)}
          </span>
        </div>
      </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-slate-300" />
          โอกาสน้อย
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-yellow-300" />
          แข่งขันได้
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-green-300" />
          โอกาสสูง
        </span>
      </div>
    </div>
  )
}
