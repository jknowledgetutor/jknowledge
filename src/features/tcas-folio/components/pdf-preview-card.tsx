"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Download, FileText, Loader2, Lock, Maximize2, X } from "lucide-react"
import { useAuth } from "@/features/auth/components/auth-provider"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { PdfImageGallery } from "@/features/tcas-folio/components/pdf-image-gallery"
import manifest from "@/features/tcas-folio/data/pages-manifest.json"
import type { TcasFolioPdfPublic } from "@/features/tcas-folio/data/content"

const COVER_SRC = `${manifest.basePath}/1.webp`
const COVER_ASPECT = manifest.width && manifest.height ? `${manifest.width} / ${manifest.height}` : "3 / 4"

const SIGN_IN_HREF = "/sign-in?redirect_url=/tcas-folio"

export function PdfPreviewCard({
  pdf,
  hasEbookAccess,
}: {
  pdf: TcasFolioPdfPublic
  hasEbookAccess: boolean
}) {
  const [fullscreen, setFullscreen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState(0) // 0-100; 0 when total unknown
  const { isSignedIn, isLoaded } = useAuth()
  const locked = isLoaded && !isSignedIn

  async function handleDownload() {
    if (downloading) return
    setDownloading(true)
    setProgress(0)
    try {
      const res = await fetch("/api/tcas-folio/download")
      if (!res.ok || !res.body) throw new Error("fetch failed")
      const total = Number(res.headers.get("Content-Length")) || 0
      const reader = res.body.getReader()
      const chunks: Uint8Array[] = []
      let received = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.length
        if (total) setProgress(Math.round((received / total) * 100))
      }
      const blob = new Blob(chunks as BlobPart[], { type: res.headers.get("Content-Type") ?? "application/pdf" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${pdf.title}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      window.open("/api/tcas-folio/download", "_blank", "noopener,noreferrer")
    } finally {
      setDownloading(false)
      setProgress(0)
    }
  }

  useEffect(() => {
    if (!fullscreen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [fullscreen])

  return (
    <div>
      {/* In-tab cover — a lightweight placeholder. The real PDF is loaded only
          when the user opens fullscreen (or is required to sign in first). */}
      <CoverCard
        title={pdf.title}
        locked={locked}
        onOpen={() => setFullscreen(true)}
      />

      <div className="pt-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-green-50">
            <FileText className="h-4.5 w-4.5 text-green-700" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-gray-900">{pdf.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-gray-500">{pdf.description}</p>
            <span className="mt-2 inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500">
              PDF · {pdf.fileSizeLabel}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-row flex-wrap gap-2">
          {locked ? (
            <Link
              href={SIGN_IN_HREF}
              className={cn(buttonVariants({ size: "lg" }), "w-full bg-green-600 text-white hover:bg-green-700 sm:w-auto")}
            >
              <Lock className="h-4 w-4" />
              เข้าสู่ระบบเพื่ออ่านเอกสาร
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "flex-1 bg-green-600 px-3 text-white hover:bg-green-700",
                  !hasEbookAccess && "sm:w-auto"
                )}
              >
                <Maximize2 className="h-4 w-4" />
                เปิดอ่านแบบเต็มจอ
              </button>
              {hasEbookAccess && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className={cn(buttonVariants({ size: "lg", variant: "outline" }), "relative flex-1 overflow-hidden border-green-600 px-3 text-green-700 hover:bg-green-50 disabled:opacity-90")}
                >
                  {downloading && progress > 0 && (
                    <span
                      className="absolute inset-y-0 left-0 bg-green-100 transition-[width] duration-150"
                      style={{ width: `${progress}%` }}
                      aria-hidden
                    />
                  )}
                  <span className="relative flex items-center gap-2">
                    {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {downloading
                      ? progress > 0
                        ? `กำลังดาวน์โหลด ${progress}%`
                        : "กำลังเริ่มดาวน์โหลด..."
                      : "ดาวน์โหลด PDF"}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {fullscreen && !locked && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 motion-safe:animate-in motion-safe:fade-in duration-200">
          <div className="flex items-center justify-between px-4 py-3">
            <h3 className="truncate pr-4 text-sm font-semibold text-white">{pdf.title}</h3>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="flex-shrink-0 rounded-full p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="ปิด"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 overflow-auto px-4 pb-4">
            <PdfImageGallery maxWidth={800} />
          </div>
        </div>
      )}
    </div>
  )
}

function CoverCard({
  title,
  locked,
  onOpen,
}: {
  title: string
  locked: boolean
  onOpen: () => void
}) {
  const inner = (
    <div
      className="relative overflow-hidden rounded-xl bg-gray-100"
      style={{ aspectRatio: COVER_ASPECT }}
    >
      <img
        src={COVER_SRC}
        alt={title}
        loading="lazy"
        decoding="async"
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105",
          locked && "scale-105 blur-sm",
        )}
      />
      {locked ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-green-900/30 backdrop-blur-[1px]">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/95 shadow-sm">
            <Lock className="h-6 w-6 text-green-700" />
          </div>
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-green-700 shadow-sm">
            เข้าสู่ระบบเพื่ออ่าน
          </span>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/40 to-transparent p-3 pt-10">
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-green-700 shadow-sm">
            แตะเพื่อเปิดอ่าน
          </span>
        </div>
      )}
    </div>
  )

  if (locked) {
    return (
      <Link
        href={SIGN_IN_HREF}
        aria-label="เข้าสู่ระบบเพื่ออ่านเอกสาร"
        className="group block"
      >
        {inner}
      </Link>
    )
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="เปิดอ่านแบบเต็มจอ"
      className="group block w-full"
    >
      {inner}
    </button>
  )
}
