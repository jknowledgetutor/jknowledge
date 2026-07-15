"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X, Lock, ChevronDown } from "lucide-react"
import { SignedIn, SignedOut } from "@/features/auth/components/auth-provider"
import { ProfileAvatarLink } from "./profile-avatar-link"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { withRedirect } from "@/features/auth/lib/validation"
import {
  ANALYZE_NAV_ITEMS,
  isAnalyzeItemActive,
  isAnalyzeGroupActive,
} from "./analyze-nav-items"

interface NavLink {
  href:   string
  label:  string
  gated?: boolean
}

interface MobileMenuProps {
  links: NavLink[]
}

function isLinkActive(pathname: string, href: string): boolean {
  return pathname.startsWith(href)
}

export function MobileMenu({ links }: MobileMenuProps) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  // Expand the วิเคราะห์ accordion by default if user is already inside that family
  const [analyzeOpen, setAnalyzeOpen] = useState(() => isAnalyzeGroupActive(pathname))
  const analyzeActive = isAnalyzeGroupActive(pathname)

  return (
    <div className="sm:hidden">
      {/* Trigger row: mobile UserButton + hamburger */}
      <div className="flex items-center gap-2">
        <SignedIn>
          <ProfileAvatarLink size={32} />
        </SignedIn>
        <button
          className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Drawer — fixed below sticky header (h-16 = 64px) */}
      {open && (
        <div className="fixed inset-x-0 top-16 z-40 border-t border-border/50 bg-white px-4 pb-5 pt-3 space-y-1 shadow-sm">
          {/* วิเคราะห์ accordion — groups single-faculty analyze + compare features */}
          <button
            type="button"
            onClick={() => setAnalyzeOpen((v) => !v)}
            aria-expanded={analyzeOpen}
            className={cn(
              "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight transition-colors",
              analyzeActive
                ? "bg-green-50 text-green-700"
                : "text-gray-800 hover:bg-gray-50 hover:text-green-600"
            )}
          >
            <span>วิเคราะห์</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-gray-400 transition-transform",
                analyzeOpen && "rotate-180"
              )}
            />
          </button>
          {analyzeOpen && (
            <div className="mt-0.5 ml-4 space-y-0.5">
              {ANALYZE_NAV_ITEMS.map((item) => {
                const active = isAnalyzeItemActive(pathname, item)
                const Icon   = item.icon
                return (
                  <Link
                    key={`${item.href}__${item.label}`}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-green-50 text-green-700 font-semibold"
                        : "text-gray-600 hover:bg-gray-50 hover:text-green-600"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          )}

          {/* Flat links */}
          {links.map(({ href, label, gated }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight transition-colors",
                isLinkActive(pathname, href)
                  ? "bg-green-50 text-green-700"
                  : "text-gray-800 hover:bg-gray-50 hover:text-green-600"
              )}
            >
              <span>{label}</span>
              {gated && (
                <SignedOut>
                  <Lock className="h-3.5 w-3.5 text-gray-400" />
                </SignedOut>
              )}
            </Link>
          ))}

          {/* Auth section */}
          <div className="pt-3 border-t border-gray-100 space-y-2">
            <SignedIn>
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight transition-colors",
                  pathname.startsWith("/dashboard")
                    ? "bg-green-50 text-green-700"
                    : "text-gray-800 hover:bg-gray-50 hover:text-green-600"
                )}
              >
                บันทึกของฉัน
              </Link>
            </SignedIn>
            <SignedOut>
              <Link
                href={withRedirect("/sign-in", pathname)}
                onClick={() => setOpen(false)}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "w-full justify-center text-gray-700"
                )}
              >
                เข้าสู่ระบบ
              </Link>
              <Link
                href={withRedirect("/sign-up", pathname)}
                onClick={() => setOpen(false)}
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "w-full justify-center bg-green-600 hover:bg-green-700 text-white"
                )}
              >
                สมัครสมาชิก
              </Link>
            </SignedOut>
          </div>
        </div>
      )}
    </div>
  )
}
