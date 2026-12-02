import { NextRequest, NextResponse } from "next/server"
import { getDownloadUrl, issueSignedToken, presignUrl } from "@vercel/blob"
import { getAuthUserId } from "@/lib/auth"
import { EBOOK_COOKIE, hasEbookAccess } from "@/lib/ebook-access"
import { TCAS_FOLIO_PDF } from "@/features/tcas-folio/data/content"

/** Signed download links expire quickly — a copied link stops working. */
const LINK_TTL_MS = 5 * 60_000

/**
 * Private Vercel Blob store holding the PDF:
 *   TCAS_FOLIO_BLOB_PATHNAME  e.g. "tcas-folio/Ebook.pdf"
 *   TCAS_FOLIO_BLOB_TOKEN     read-write token of that store (falls back to BLOB_READ_WRITE_TOKEN)
 */
async function privateDownloadUrl(): Promise<string | null> {
  const pathname = process.env.TCAS_FOLIO_BLOB_PATHNAME
  const token = process.env.TCAS_FOLIO_BLOB_TOKEN ?? process.env.BLOB_READ_WRITE_TOKEN
  if (!pathname || !token) return null

  const validUntil = Date.now() + LINK_TTL_MS
  const signed = await issueSignedToken({ pathname, operations: ["get"], validUntil, token })
  const { presignedUrl } = await presignUrl(signed, { operation: "get", pathname, validUntil, access: "private" })
  return getDownloadUrl(presignedUrl) // ?download=1 → browser saves the file
}

export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) {
    return new Response("Unauthorized", { status: 401 })
  }

  if (!hasEbookAccess(req.cookies.get(EBOOK_COOKIE)?.value)) {
    return new Response("Forbidden", { status: 403 })
  }

  const signedUrl = await privateDownloadUrl()
  if (signedUrl) return NextResponse.redirect(signedUrl)

  // ponytail: transitional fallback to the old public blob until the private
  // store env vars are set — remove (and delete the public file) after cut-over.
  console.warn("[tcas-folio/download] private blob not configured — serving public URL")
  return NextResponse.redirect(`${TCAS_FOLIO_PDF.fileUrl}?download=1`)
}
