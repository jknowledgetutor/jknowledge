"use client"

import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { AuthShell } from "@/features/auth/components/auth-shell"
import { OAuthButtons } from "@/features/auth/components/oauth-buttons"
import { AuthErrorBanner, AuthInfoBanner } from "@/features/auth/components/form-primitives"
import { getAuthErrorMessage } from "@/features/auth/lib/auth-errors"
import { getSafeRedirect } from "@/features/auth/lib/validation"
import { detectInAppBrowser } from "@/features/auth/lib/in-app-browser"

export default function SignInPage() {
  const supabase = createClient()
  const searchParams = useSearchParams()
  const redirectTo = getSafeRedirect(searchParams.get("redirect_url"))

  const [globalError, setGlobalError] = useState<string | undefined>(
    searchParams.get("error") === "oauth"
      ? "เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่"
      : undefined
  )
  const [inAppWarning, setInAppWarning] = useState<string | undefined>(undefined)

  useEffect(() => {
    const inApp = detectInAppBrowser()
    if (inApp) {
      setInAppWarning(
        `คุณเปิดผ่านแอป ${inApp.name} ซึ่ง Google อาจไม่อนุญาตให้เข้าสู่ระบบ — แตะเมนู "เปิดในเบราว์เซอร์" เพื่อเข้าสู่ระบบได้ปกติ`
      )
    }
  }, [])

  async function handleOAuth() {
    const callback = `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback },
    })
    if (error) setGlobalError(getAuthErrorMessage(error))
  }

  return (
    <AuthShell
      title="เข้าสู่ระบบ"
      subtitle="ยินดีต้อนรับกลับมา"
      toggle={{ question: "ยังไม่มีบัญชี?", linkText: "สมัครสมาชิก", href: "/sign-up" }}
    >
      <AuthInfoBanner message={inAppWarning} />
      <AuthErrorBanner error={globalError} />
      <OAuthButtons onSelect={handleOAuth} />

      <p className="mt-4 text-center text-xs text-gray-500">
        เราใช้บัญชี Google เพื่อยืนยันตัวตนเท่านั้น ไม่มีรหัสผ่านใหม่ให้จำ
      </p>
    </AuthShell>
  )
}
