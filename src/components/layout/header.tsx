"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Lock } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { SignedIn, SignedOut, useAuth } from "@/features/auth/components/auth-provider"
import { MobileMenu } from "./mobile-menu"
import { ProfileAvatarLink } from "./profile-avatar-link"
import { NavDropdown } from "./nav-dropdown"
import { withRedirect } from "@/features/auth/lib/validation"
import { isAdmin } from "@/lib/is-admin"

// Flat links shown to the right of the วิเคราะห์ dropdown. The analyze family
// is a separate item rendered as <NavDropdown>.
const NAV_LINKS = [
  { href: "/scores",     label: "คะแนนย้อนหลัง" },
  { href: "/mbti",       label: "ทดสอบ MBTI" },
  { href: "/tcas-folio", label: "TCAS Folio", gated: true },
]

function isLinkActive(pathname: string, href: string): boolean {
  return pathname.startsWith(href)
}

export default function Header() {
  const pathname = usePathname()
  const { user } = useAuth()
  const admin = isAdmin(user)

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <Image
            src="/jknowledge_logo.png"
            alt="Jknowledge"
            width={32}
            height={32}
            className="rounded-lg"
            priority
          />
          <span className="text-lg font-bold text-gray-900">Jknowledge</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-gray-600">
          <NavDropdown label="วิเคราะห์" />
          {NAV_LINKS.map(({ href, label, gated }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-1 transition-colors hover:text-green-600",
                isLinkActive(pathname, href) && "text-green-600 font-semibold"
              )}
            >
              {label}
              {gated && (
                <SignedOut>
                  <Lock className="h-3 w-3 text-gray-400" />
                </SignedOut>
              )}
            </Link>
          ))}
          <SignedIn>
            <Link
              href="/dashboard"
              className={cn(
                "transition-colors hover:text-green-600",
                pathname.startsWith("/dashboard") && "text-green-600 font-semibold"
              )}
            >
              บันทึกของฉัน
            </Link>
          </SignedIn>
          {admin && (
            <Link
              href="/admin"
              className={cn(
                "transition-colors hover:text-green-600",
                pathname.startsWith("/admin") && "text-green-600 font-semibold"
              )}
            >
              Admin
            </Link>
          )}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {/* Desktop auth */}
          <div className="hidden sm:flex items-center gap-2">
            <SignedOut>
              <Link
                href={withRedirect("/sign-in", pathname)}
                className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-gray-600 hover:text-green-600")}
              >
                เข้าสู่ระบบ
              </Link>
              <Link
                href={withRedirect("/sign-up", pathname)}
                className={cn(buttonVariants({ size: "sm" }), "bg-green-600 hover:bg-green-700 text-white")}
              >
                สมัครสมาชิก
              </Link>
            </SignedOut>
            <SignedIn>
              <ProfileAvatarLink size={36} />
            </SignedIn>
          </div>

          {/* Mobile: hamburger + drawer — isolated in MobileMenu */}
          <MobileMenu links={NAV_LINKS} />
        </div>

      </div>
    </header>
  )
}
