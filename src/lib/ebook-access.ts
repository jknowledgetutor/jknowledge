import "server-only"
import { signToken, verifyToken } from "./signed-token"

/** Cookie set by /api/qr/ebook when a printed QR card is scanned. */
export const EBOOK_COOKIE = "ebook_access"
const PURPOSE = "ebook-access"
const VERSION = "v1" // bump to revoke every issued entitlement

export const ebookAccessToken = () => signToken(PURPOSE, VERSION)
export const hasEbookAccess = (cookieValue: string | undefined) => verifyToken(PURPOSE, VERSION, cookieValue)
