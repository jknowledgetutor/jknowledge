import Image from "next/image"
import Link from "next/link"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { BackButton } from "./back-button"

interface AuthShellProps {
  title:    string
  subtitle: string
  children: React.ReactNode
  /** Footer toggle: "ยังไม่มีบัญชี? สมัครสมาชิก" / "มีบัญชีอยู่แล้ว? เข้าสู่ระบบ" */
  toggle: {
    question: string
    linkText: string
    href:     string
  }
}

// Trust points shown on the desktop-only side panel. Same "First Friend" voice
// as the reassurance line under the button — filling the empty desktop space
// with the exact reassurance a first-time visitor needs, not decoration.
const TRUST_POINTS = [
  "สมัครง่าย ยืนยันตัวตนด้วยบัญชี Google",
  "ข้อมูลจริงจากคะแนนย้อนหลัง ไม่มีการตัดสินหรือฟันธง",
  "รู้โอกาสติดได้ภายใน 60 วินาที",
]

export function AuthShell({ title, subtitle, children, toggle }: AuthShellProps) {
  return (
    // Neutral canvas (not white) — the aside and the card both read as
    // elevated panels resting on a surface, per DESIGN.md's tonal-layering
    // elevation model applied at page scale, not shadow-by-default.
    <main className="flex min-h-[calc(100dvh-4rem)] justify-center bg-gray-50">
      {/* Composition is capped so the aside (flex-1) stops growing past a
          reasonable width on ultra-wide monitors — without this, fixed-amount
          content (headline + 3 lines) reads emptier the wider the screen gets.
          Below the cap this is a no-op; it only engages past ~1680px. */}
      <div className="flex w-full max-w-[1680px]">
        {/* Desktop-only side panel — replaces empty gradient space with the
            reassurance a first-time visitor needs, per "Reduce Anxiety".
            Soft corner + ambient shadow reads as a floating panel rather than
            a flat color fill butted against the card region. */}
        <aside
          className={cn(
            "relative hidden flex-1 flex-col justify-between bg-green-50 px-12 py-12 lg:flex",
            "lg:rounded-r-[40px] lg:shadow-[8px_0_32px_-16px_oklch(0.568_0.158_149/0.25)]"
          )}
        >
          <div className="flex items-center gap-2.5">
            <Image
              src="/jknowledge_logo.png"
              alt=""
              width={98}
              height={98}
              className="rounded-lg"
            />
            <span className="text-lg font-bold text-gray-900">Jknowledge</span>
          </div>

          <div className="max-w-sm space-y-6">
            <h2
              className="animate-card-enter text-2xl font-bold leading-snug tracking-tight text-balance text-gray-900"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              รุ่นพี่คนแรกที่บอกโอกาสติดตรงๆ
            </h2>
            <ul className="space-y-3.5">
              {TRUST_POINTS.map((point, i) => (
                <li
                  key={point}
                  className="animate-card-enter flex items-start gap-2.5 text-sm text-gray-700"
                  style={{ "--i": i + 2 } as React.CSSProperties}
                >
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-700" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <p
            className="animate-card-enter text-xs text-gray-500"
            style={{ "--i": 5 } as React.CSSProperties}
          >
            © Jknowledge 2026
          </p>
        </aside>

        {/* Card region — transparent over the gray-50 canvas so the white card
            itself is the only elevated surface here (fixed width on desktop so
            it never stretches into dead space on ultra-wide monitors; the
            aside (flex-1) absorbs extra width instead) */}
        <div className="flex w-full items-start justify-center px-4 pt-8 pb-16 sm:items-center sm:pt-12 lg:w-[520px] lg:shrink-0">
          <div
            className="w-full max-w-sm animate-card-enter"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            {/* Top bar: back button + brand mark — only below lg (side panel carries the brand mark on desktop) */}
            <div className="mb-6 flex items-center lg:hidden">
              <BackButton />

              <div className="flex flex-1 items-center justify-center gap-2.5">
                <Image
                  src="/jknowledge_logo.png"
                  alt=""
                  width={28}
                  height={28}
                  className="rounded-lg"
                  priority
                />
                <span className="text-base font-bold text-gray-900">Jknowledge</span>
              </div>

              {/* Spacer เท่ากับ back button เพื่อให้ brand mark อยู่กึ่งกลาง */}
              <div className="w-[72px]" aria-hidden="true" />
            </div>

            {/* Desktop: slim back button only, brand mark already in the side panel */}
            <div className="mb-6 hidden lg:block">
              <BackButton />
            </div>

            {/* Card — real elevation by default (not the flat/hover-only pattern
                used for content cards elsewhere): this is the one signature
                surface on the page. Shadow deepens on focus-within so the card
                visibly "responds" once the user is engaging with it. */}
            <div
              className={cn(
                "group rounded-2xl border border-gray-200 bg-white p-6 sm:p-8",
                "shadow-[0_1px_2px_oklch(0_0_0/0.04),0_16px_40px_-12px_oklch(0.568_0.158_149/0.16)]",
                "transition-shadow duration-300 ease-[var(--ease-out-quart)]",
                "focus-within:shadow-[0_2px_4px_oklch(0_0_0/0.06),0_24px_56px_-12px_oklch(0.568_0.158_149/0.24)]"
              )}
            >
              {/* Header */}
              <div className="mb-8 text-center">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
                <p className="mt-1.5 text-sm text-gray-500">{subtitle}</p>
              </div>

              {children}
            </div>

            {/* Footer toggle outside the card so it doesn't compete with primary action */}
            <p className="mt-8 text-center text-sm text-gray-500">
              {toggle.question}{" "}
              <Link
                href={toggle.href}
                className="font-semibold text-green-700 underline-offset-4 hover:text-green-800 hover:underline"
              >
                {toggle.linkText}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
