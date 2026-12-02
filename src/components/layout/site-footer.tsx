import Link from "next/link"
import { CookieSettingsButton } from "./cookie-settings-button"

// Single source of truth for the site footer — used on every page so the
// footer is identical everywhere (nav + legal + attribution + copyright).
// Previously each page hand-rolled its own <footer>, which drifted in color,
// size, and disclaimer wording.

const footerLinks: { href: string; label: string }[] = [
  { href: "/tcas/calculator", label: "TCAS Calculator" },
  { href: "/tcas/min-scores", label: "คะแนนต่ำสุด TCAS" },
  { href: "/scores",          label: "คะแนนย้อนหลัง" },
  { href: "/analyze/compare", label: "เปรียบเทียบคณะ" },
  { href: "/mbti",            label: "MBTI คณะ" },
  { href: "/privacy",         label: "ความเป็นส่วนตัว" },
  { href: "/terms",           label: "เงื่อนไข" },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-gray-100 bg-white px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-3">
        <nav
          aria-label="ลิงก์ส่วนท้าย"
          className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] font-medium text-gray-500"
        >
          {footerLinks.map((link) => (
            <Link key={link.href} href={link.href} className="transition-colors hover:text-green-700">
              {link.label}
            </Link>
          ))}
          <CookieSettingsButton className="transition-colors hover:text-green-700" />
        </nav>

        <div className="space-y-1 text-center">
          <p className="text-xs text-gray-500">
            © 2026 Jknowledge · ผลลัพธ์เป็นการประมาณการ ไม่ใช่การรับประกันการสอบติด
          </p>
          <p className="text-[11px] text-gray-400">
            ข้อมูลคะแนน TCAS อ้างอิงจาก mytcas · แบบทดสอบ MBTI อ้างอิงทฤษฎี Myers-Briggs Type Indicator
          </p>
        </div>
      </div>
    </footer>
  )
}
