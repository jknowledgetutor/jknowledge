import { readFile } from "fs/promises"
import { join } from "path"
import { getAuthUserId } from "@/lib/auth"
import { PUBLIC_PAGES } from "@/features/tcas-folio/data/pages"
import manifest from "@/features/tcas-folio/data/pages-manifest.json"

// Files under /private are bundled for this route via next.config
// (outputFileTracingIncludes) — they are never served from /public.
const PRIVATE_DIR = join(process.cwd(), "private", "tcas-folio", "pages")

export async function GET(_req: Request, { params }: { params: Promise<{ page: string }> }) {
  const { page } = await params
  const n = Number(page)
  if (!Number.isInteger(n) || n <= PUBLIC_PAGES || n > manifest.numPages) {
    return new Response("Not found", { status: 404 })
  }
  if (!(await getAuthUserId())) {
    return new Response("Unauthorized", { status: 401 })
  }

  const file = await readFile(join(PRIVATE_DIR, `${n}.webp`))
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "image/webp",
      // Per-user content: browser may cache it, shared caches/CDN must not.
      "Cache-Control": "private, max-age=86400",
    },
  })
}
