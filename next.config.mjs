/** @type {import('next').NextConfig} */
const nextConfig = {
  // TCAS Folio pages 4+ are served by a signed-in-only route from /private
  // (not /public), so they must be bundled with that route.
  outputFileTracingIncludes: {
    "/api/tcas-folio/page/\\[page\\]": ["./private/tcas-folio/pages/**/*"],
  },

  // Tree-shake to per-icon imports for common heavy packages — turns
  // `import { X } from "lucide-react"` into the same bundle as the
  // explicit subpath import. Especially impactful for lucide (46 imports).
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "@base-ui/react",
    ],
  },

  images: {
    // Allow Next.js to optimize remote images instead of forcing `unoptimized`
    // on UniversityLogo (which served raw, full-size PNGs every time).
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" }, // Google OAuth avatars
      { protocol: "https", hostname: "img.clerk.com" }, // legacy — remove after Clerk cleanup
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "img.youtube.com" },
    ],
    // Prefer modern formats — AVIF first, WebP fallback. Cuts logo bytes ~40-60%.
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
