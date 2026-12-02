import { NextRequest, NextResponse } from "next/server"
import { EBOOK_COOKIE, ebookAccessToken } from "@/lib/ebook-access"
import { safeEqual } from "@/lib/signed-token"
import { RATE_RULES, ipFrom, rateLimit } from "@/server/rate-limit"

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year — printed card has no expiry

export async function GET(req: NextRequest) {
  const secret = process.env.EBOOK_QR_SECRET
  const code = req.nextUrl.searchParams.get("code")

  // Limit guesses at the printed-card secret.
  if (!(await rateLimit("ebook-qr", RATE_RULES.ebookQr, ipFrom(req.headers)))) {
    return new Response("Too many attempts — please try again later.", { status: 429 })
  }

  const res = NextResponse.redirect(new URL("/tcas-folio", req.url))

  if (secret && code && safeEqual(code, secret)) {
    // Signed value — a hand-set "ebook_access=1" no longer grants access.
    res.cookies.set(EBOOK_COOKIE, ebookAccessToken(), {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: COOKIE_MAX_AGE,
      path: "/",
    })
  }

  return res
}
