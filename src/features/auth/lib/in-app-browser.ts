/**
 * Detects known in-app webviews (LINE, Instagram, Facebook, WeChat) where
 * Google blocks OAuth sign-in outright. These are also this product's main
 * social-share entry points, so a silent Google-side block here is a real
 * acquisition-funnel leak, not just an edge case.
 */
export function detectInAppBrowser(): { name: string } | null {
  if (typeof navigator === "undefined") return null
  const ua = navigator.userAgent

  if (/\bLine\//i.test(ua)) return { name: "LINE" }
  if (/FBAN|FBAV/i.test(ua)) return { name: "Facebook" }
  if (/Instagram/i.test(ua)) return { name: "Instagram" }
  if (/MicroMessenger/i.test(ua)) return { name: "WeChat" }

  return null
}
