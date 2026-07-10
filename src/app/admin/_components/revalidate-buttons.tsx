"use client"

import { useTransition } from "react"
import { RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toaster"
import { revalidateCacheAction } from "@/server/admin-actions"
import { CACHE_TAGS, type CacheTag } from "@/server/cache-tags"

const TAG_LABELS: Record<CacheTag, string> = {
  "tcas-scores": "คะแนน TCAS",
  faculties: "คณะ",
  universities: "มหาวิทยาลัย",
  mbti: "MBTI",
}

export function RevalidateButtons() {
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()

  const run = (tags: CacheTag[], label: string) =>
    startTransition(async () => {
      try {
        const res = await revalidateCacheAction(tags)
        if (res.ok) toast(`ล้าง cache: ${label} แล้ว`, "success")
        else toast("ไม่มีสิทธิ์ดำเนินการ", "error")
      } catch {
        toast("เกิดข้อผิดพลาด ลองใหม่อีกครั้ง", "error")
      }
    })

  return (
    <div className="flex flex-wrap items-center gap-2">
      {CACHE_TAGS.map((tag) => (
        <button
          key={tag}
          type="button"
          disabled={pending}
          onClick={() => run([tag], TAG_LABELS[tag])}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors",
            "hover:border-green-300 hover:bg-green-50 hover:text-green-700",
            "disabled:cursor-not-allowed disabled:opacity-50"
          )}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", pending && "animate-spin")} />
          {TAG_LABELS[tag]}
        </button>
      ))}
      <button
        type="button"
        disabled={pending}
        onClick={() => run([...CACHE_TAGS], "ทั้งหมด")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white transition-colors",
          "hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        )}
      >
        <RefreshCw className={cn("h-3.5 w-3.5", pending && "animate-spin")} />
        ล้างทั้งหมด
      </button>
    </div>
  )
}
