"use client"

import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { AuthShell } from "@/features/auth/components/auth-shell"
import { OAuthButtons } from "@/features/auth/components/oauth-buttons"
import { AuthErrorBanner } from "@/features/auth/components/form-primitives"
import { getAuthErrorMessage } from "@/features/auth/lib/auth-errors"
import { getSafeRedirect } from "@/features/auth/lib/validation"
import { useToast } from "@/components/ui/toaster"

export default function SignInPage() {
  const supabase = createClient()
  const searchParams = useSearchParams()
  const redirectTo = getSafeRedirect(searchParams.get("redirect_url"))
  const { toast } = useToast()

  const [globalError, setGlobalError] = useState<string | undefined>(
    searchParams.get("error") === "oauth"
      ? "เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่"
      : undefined
  )

  async function handleOAuth() {
    const callback = `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback },
    })
    if (error) {
      const msg = getAuthErrorMessage(error)
      setGlobalError(msg)
      toast(msg, "error")
    }
  }

  return (
    <AuthShell
      title="เข้าสู่ระบบ"
      subtitle="ยินดีต้อนรับกลับมา"
      toggle={{ question: "ยังไม่มีบัญชี?", linkText: "สมัครสมาชิก", href: "/sign-up" }}
    >
      <AuthErrorBanner error={globalError} />
      <OAuthButtons onSelect={handleOAuth} />
    </AuthShell>
  )
}
