import { NextRequest, NextResponse } from "next/server"
import { getDownloadUrl, issueSignedToken, presignUrl } from "@vercel/blob"
import { getAuthUserId } from "@/lib/auth"
import { EBOOK_COOKIE, hasEbookAccess } from "@/lib/ebook-access"

/** Signed download links expire quickly — a copied link stops working. */
const LINK_TTL_MS = 5 * 60_000
const PDF_PATHNAME = "tcas-folio/Ebook.pdf"

/**
 * The PDF lives in a private Vercel Blob store ("tcas-folio-private"), authed
 * with the deployment's OIDC token. TCAS_FOLIO_STORE_ID is set by connecting
 * the store with the "TCAS_FOLIO" prefix — it must be passed explicitly,
 * because BLOB_STORE_ID points at the older public store.
 */
async function signedDownloadUrl(storeId: string): Promise<string> {
  const validUntil = Date.now() + LINK_TTL_MS
  const signed = await issueSignedToken({ pathname: PDF_PATHNAME, operations: ["get"], validUntil, storeId })
  const { presignedUrl } = await presignUrl(signed, {
    operation: "get",
    pathname: PDF_PATHNAME,
    validUntil,
    access: "private",
  })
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

  const storeId = process.env.TCAS_FOLIO_STORE_ID
  if (!storeId) {
    console.error("[tcas-folio/download] TCAS_FOLIO_STORE_ID is not set")
    return new Response("Download unavailable", { status: 503 })
  }

  try {
    return NextResponse.redirect(await signedDownloadUrl(storeId))
  } catch (err) {
    console.error("[tcas-folio/download] signing failed", err)
    return new Response("Download unavailable", { status: 503 })
  }
}
