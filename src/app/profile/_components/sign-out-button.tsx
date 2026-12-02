"use client"

import { LogOut } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

export function SignOutButton() {
  async function handleSignOut() {
    await createClient().auth.signOut()
    window.location.href = "/"
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium text-red-600 transition-colors",
        "hover:bg-red-50"
      )}
    >
      <LogOut className="h-4 w-4" />
      ออกจากระบบ
    </button>
  )
}
