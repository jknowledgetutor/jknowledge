import { NextRequest, NextResponse } from "next/server"
import { getAuthUserId } from "@/lib/auth"
import { TCAS_FOLIO_PDF } from "@/features/tcas-folio/data/content"

export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) {
    return new Response("Unauthorized", { status: 401 })
  }

  const hasEbookAccess = req.cookies.get("ebook_access")?.value === "1"
  if (!hasEbookAccess) {
    return new Response("Forbidden", { status: 403 })
  }

  return NextResponse.redirect(TCAS_FOLIO_PDF.fileUrl)
}
