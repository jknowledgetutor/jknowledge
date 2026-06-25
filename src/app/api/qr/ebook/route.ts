import { NextRequest, NextResponse } from "next/server"

const COOKIE_NAME = "ebook_access"
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year — printed card has no expiry

export async function GET(req: NextRequest) {
  const secret = process.env.EBOOK_QR_SECRET
  const code = req.nextUrl.searchParams.get("code")

  const redirectUrl = new URL("/tcas-folio", req.url)
  const res = NextResponse.redirect(redirectUrl)

  if (secret && code === secret) {
    res.cookies.set(COOKIE_NAME, "1", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: COOKIE_MAX_AGE,
      path: "/",
    })
  }

  return res
}
