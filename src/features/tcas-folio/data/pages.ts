import manifest from "./pages-manifest.json"

/**
 * Pages 1–PUBLIC_PAGES are a public preview (served from /public). The rest
 * live in /private and are served by /api/tcas-folio/page/[page] to signed-in
 * users only.
 */
export const PUBLIC_PAGES = 3

export function pageSrc(page: number): string {
  return page <= PUBLIC_PAGES ? `${manifest.basePath}/${page}.webp` : `/api/tcas-folio/page/${page}`
}
