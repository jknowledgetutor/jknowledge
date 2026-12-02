import { NextRequest, NextResponse } from "next/server"
import { getAuthUserId } from "@/lib/auth"
import { TCAS_FOLIO_PDF } from "@/features/tcas-folio/data/content"
import { EBOOK_COOKIE, hasEbookAccess } from "@/lib/ebook-access"

export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) {
    return new Response("Unauthorized", { status: 401 })
  }

  if (!hasEbookAccess(req.cookies.get(EBOOK_COOKIE)?.value)) {
    return new Response("Forbidden", { status: 403 })
  }

  // ?download=1 makes Vercel Blob send Content-Disposition: attachment, so the
  // browser streams the ~100 MB file straight to disk.
  return NextResponse.redirect(`${TCAS_FOLIO_PDF.fileUrl}?download=1`)
}
